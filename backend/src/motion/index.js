// Motion routes (/api/motion/*): describe a video (optionally attach a reference video), Claude writes it as a code
// film under the house motion rules, the sandbox renders it. Signed in with a bearer key (free one-click keys work).

import { createReadStream, statSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { config } from '../config.js'
import { sessionKey, closedUntil, getKey } from '../host/db.js'
import { checkTurnstile, TURNSTILE_SITE_KEY, turnstileOn } from '../host/turnstile.js'
import { isMasked, describeMask } from '../host/ipguard.js'
import { createMotionJob, getMotionJob, listMotionJobs, listAllMotionJobs, motionUsage, updateMotionJob, newMotionId, motionPrefs, setMotionPrefs } from './db.js'
import { startMotion, resumeMotion, motionReady, videoPath, posterPath, SIZES, ASSET_DIR, REF_DIR } from './pipeline.js'

const envNum = (name, d) => { const v = Number(process.env[name]); return Number.isFinite(v) && v >= 0 ? v : d }
// Limits: one new film a day per free key and per IP, plus a couple of revisions of it;
// a free key can't spend more than a couple of dollars a day, and the whole service has a daily ceiling.
const LIMITS = {
  newPerDay: envNum('MOTION_FREE_NEW', 1), // new films per key / IP per 24 h
  totalPerDay: envNum('MOTION_FREE_TOTAL', 3), // new films + revisions per key / IP per 24 h
  keyUsd: envNum('MOTION_FREE_USD', 2.5), // dollars per key / IP per 24 h
  dayUsd: envNum('MOTION_DAILY_USD', 25), // dollars per 24 h, everyone (owner keys excluded from the check)
}
const MAX_PROMPT = 2000
const MAX_REF = 80 * 1024 * 1024
// user files: logo / images / short videos the film may use. Cloudflare caps a request at 100 MB, so the
// whole upload (reference + files) stays under 95 MB.
const MAX_ASSETS = 8
const MAX_IMAGE = 10 * 1024 * 1024
const MAX_VIDEO = 30 * 1024 * 1024
const MAX_UPLOAD = 95 * 1024 * 1024
const MAX_INSTRUCTIONS = 2000
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
const VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime'])
// a file name the renderer and the film can use: lower-case, [a-z0-9_-], ≤ 40 chars, unique within the film
const assetName = (orig, used) => {
  let base = String(orig || '').replace(/\.[^.]*$/, '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i').replace(/[^a-z0-9_-]+/g, '-').replace(/^[-_]+|[-_]+$/g, '').slice(0, 32) || 'dosya'
  if (!/^[a-z0-9]/.test(base)) base = 'f' + base
  let n = base, i = 2
  while (used.has(n)) n = `${base}-${i++}`
  used.add(n); return n
}
const DURS = [6, 8, 10, 12, 15, 20, 25, 30]

const ok = (data) => ({ ok: true, data })
const bad = (reply, status, error, extra = {}) => reply.code(status).send({ ok: false, error, ...extra })

const js = (s, d) => { try { return JSON.parse(s || '') ?? d } catch { return d } }
function view(j, mine) {
  let plan = {}
  try { plan = JSON.parse(j.plan_json || '{}') || {} } catch {}
  const assets = js(j.assets, []).map((a) => ({ name: a.name, kind: a.kind, orig: a.orig }))
  return {
    id: j.id, parent_id: j.parent_id, prompt: j.prompt, aspect: j.aspect, dur: j.dur, has_ref: !!j.has_ref,
    status: j.status, stage: j.stage, progress: j.progress, error: j.status === 'error' ? j.error : null,
    title: plan.title || null, concept: plan.concept || null, beats: Array.isArray(plan.beats) ? plan.beats.slice(0, 12) : [],
    palette: plan.palette || null, has_video: !!videoPath(j.id), public: !!j.public, mine,
    assets: mine ? assets : [], log: mine ? js(j.log, []) : [], detail: js(j.detail, null),
    created_at: j.created_at, finished_at: j.finished_at,
  }
}

export async function registerMotion(app) {
  resumeMotion().catch((e) => console.error('motion resume failed', e))
  const keyOf = (req) => sessionKey(req.cookies?.cg_motion)
  const isOwner = (k) => k?.label === 'owner'
  const fromSite = (req) => req.headers.origin === config.publicUrl && req.headers['sec-fetch-site'] === 'same-origin'
  // maintenance: no new films or revisions for anyone but the owner; existing videos stay readable
  const MAINT = process.env.MOTION_MAINTENANCE === '1'
  const inMaint = (k, reply) => { if (!MAINT || isOwner(k)) return false; bad(reply, 503, 'maintenance'); return true }
  const guard = async (req, reply) => {
    const k = keyOf(req)
    if (!k) return bad(reply, 401, 'not_authenticated')
    req.motionKey = k
  }
  // limits for a new film or a revision; owner keys are not limited
  const overLimit = (k, ip, revision) => {
    if (isOwner(k)) return null
    const u = motionUsage(k.id, ip)
    if (u.all.usd >= LIMITS.dayUsd) return 'service_busy'
    if (!revision && (u.keyNew >= LIMITS.newPerDay || u.ipNew >= LIMITS.newPerDay)) return 'quota_exceeded'
    if (u.key.n >= LIMITS.totalPerDay || u.ip.n >= LIMITS.totalPerDay) return 'quota_exceeded'
    if (u.key.usd >= LIMITS.keyUsd || u.ip.usd >= LIMITS.keyUsd) return 'quota_exceeded'
    if (listMotionJobs(k.id, 5).some((j) => j.status === 'running')) return 'busy'
    return null
  }
  const gate = async (req, reply, k, cfToken) => {
    if (isOwner(k)) return false
    if (!fromSite(req)) { bad(reply, 403, 'browser_required'); return true }
    const v = await checkTurnstile(cfToken, req.ip, 'motion')
    if (v !== 'ok') { bad(reply, 403, 'captcha_required'); return true }
    const m = await isMasked(req.ip)
    if (m) { bad(reply, 403, 'vpn_blocked', { vpn: describeMask(m) }); return true }
    return false
  }

  app.addHook('preHandler', async (req, reply) => {
    const path = req.url.split('?')[0]
    if (!path.startsWith('/api/motion/') || path === '/api/motion/info') return
    const until = closedUntil()
    if (!until || isOwner(keyOf(req))) return
    return reply.code(503).send({ ok: false, error: 'service_closed', opens_at: until })
  })

  app.get('/api/motion/info', async (req) => {
    const k = keyOf(req)
    const u = k ? motionUsage(k.id, req.ip) : null
    return ok({
      ready: motionReady(), aspects: Object.keys(SIZES), durations: DURS, max_prompt: MAX_PROMPT, max_ref_bytes: MAX_REF,
      ref_required: true, max_assets: MAX_ASSETS, max_image_bytes: MAX_IMAGE, max_video_bytes: MAX_VIDEO, max_upload_bytes: MAX_UPLOAD,
      max_instructions: MAX_INSTRUCTIONS, public: true, maintenance: MAINT,
      turnstile_site_key: turnstileOn() ? TURNSTILE_SITE_KEY : null,
      authed: !!k, owner: isOwner(k), open: true, closed_until: closedUntil() || null,
      usage: u && !isOwner(k) ? { new_left: Math.max(0, LIMITS.newPerDay - Math.max(u.keyNew, u.ipNew)), total_left: Math.max(0, LIMITS.totalPerDay - Math.max(u.key.n, u.ip.n)) } : null,
    })
  })

  app.post('/api/motion/jobs', { preHandler: guard }, async (req, reply) => {
    const k = req.motionKey
    if (inMaint(k, reply)) return
    if (!motionReady()) return bad(reply, 503, 'not_configured')
    // multipart: fields + `ref` (the reference video, required) + up to MAX_ASSETS `asset` files (the user's logo, images, clips)
    let fields = {}, ref = null, total = 0
    const files = [], used = new Set()
    try {
      for await (const part of req.parts({ limits: { fileSize: MAX_REF, files: 1 + MAX_ASSETS, fields: 6, parts: 16 } })) {
        if (part.type === 'file') {
          const buf = await part.toBuffer()
          if (part.file.truncated) return bad(reply, 413, 'file_too_large')
          total += buf.length
          if (total > MAX_UPLOAD) return bad(reply, 413, 'upload_too_large')
          if (!buf.length) continue
          if (part.fieldname === 'ref') {
            if (!VIDEO_TYPES.has(part.mimetype)) return bad(reply, 400, 'ref_not_video')
            ref = buf
          } else if (part.fieldname === 'asset') {
            if (files.length >= MAX_ASSETS) return bad(reply, 400, 'too_many_files')
            const kind = IMAGE_TYPES.has(part.mimetype) ? 'image' : VIDEO_TYPES.has(part.mimetype) ? 'video' : null
            if (!kind) return bad(reply, 400, 'bad_file_type')
            if (buf.length > (kind === 'image' ? MAX_IMAGE : MAX_VIDEO)) return bad(reply, 413, kind === 'image' ? 'image_too_large' : 'video_too_large')
            files.push({ kind, buf, orig: String(part.filename || '').slice(0, 80), name: assetName(part.filename, used) })
          }
        } else fields[part.fieldname] = String(part.value ?? '')
      }
    } catch (e) {
      return bad(reply, e?.code === 'FST_REQ_FILE_TOO_LARGE' ? 413 : 400, e?.code === 'FST_REQ_FILE_TOO_LARGE' ? 'file_too_large' : 'bad_request')
    }
    // note: no film without a reference video for now
    if (!ref) return bad(reply, 400, 'ref_required')
    const prompt = fields.prompt?.trim() || ''
    const aspect = SIZES[fields.aspect] ? fields.aspect : '16:9'
    const dur = DURS.includes(Number(fields.dur)) ? Number(fields.dur) : 12
    if (prompt.length < 10) return bad(reply, 400, 'prompt_too_short')
    if (prompt.length > MAX_PROMPT) return bad(reply, 400, 'prompt_too_long')
    if (await gate(req, reply, k, fields.cf_token)) return
    const lim = overLimit(k, req.ip, false)
    if (lim) return bad(reply, 429, lim)
    const id = newMotionId()
    const assets = files.map(({ kind, orig, name, buf }) => {
      const dir = join(ASSET_DIR, id); mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, name), buf)
      return { name, kind, orig, bytes: buf.length }
    })
    createMotionJob({ id, keyId: k.id, ip: req.ip, prompt, aspect, dur, hasRef: !!ref, assets, assetRoot: assets.length ? id : null })
    // the reference is kept on disk until the film is done, so a backend restart can resume the job
    writeFileSync(join(REF_DIR, `${id}.bin`), ref)
    startMotion(id, ref)
    return ok({ id })
  })

  app.post('/api/motion/jobs/:id/revise', { preHandler: guard }, async (req, reply) => {
    const k = req.motionKey
    if (inMaint(k, reply)) return
    const parent = getMotionJob(req.params.id)
    if (!parent || (parent.key_id !== k.id && !isOwner(k))) return bad(reply, 404, 'not_found')
    if (parent.status !== 'done' || !parent.film) return bad(reply, 409, 'not_ready')
    const instruction = String(req.body?.instruction || '').trim()
    if (instruction.length < 3) return bad(reply, 400, 'prompt_too_short')
    if (instruction.length > MAX_PROMPT) return bad(reply, 400, 'prompt_too_long')
    if (await gate(req, reply, k, req.body?.cf_token)) return
    const lim = overLimit(k, req.ip, true)
    if (lim) return bad(reply, 429, lim)
    const id = createMotionJob({ keyId: parent.key_id, parentId: parent.id, ip: req.ip, prompt: instruction, aspect: parent.aspect, dur: parent.dur, hasRef: false, assets: JSON.parse(parent.assets || '[]'), assetRoot: parent.asset_root })
    startMotion(id)
    return ok({ id })
  })

  // the key's standing instructions for Vesper. The house rules stay private; on a conflict Vesper follows these for that point only.
  app.get('/api/motion/prefs', { preHandler: guard }, async (req) => ok(motionPrefs(req.motionKey.id)))
  app.put('/api/motion/prefs', { preHandler: guard }, async (req, reply) => {
    const text = String(req.body?.instructions ?? '').replace(/\r\n/g, '\n').trim()
    if (text.length > MAX_INSTRUCTIONS) return bad(reply, 400, 'instructions_too_long')
    if (!isOwner(req.motionKey) && !fromSite(req)) return bad(reply, 403, 'browser_required')
    setMotionPrefs(req.motionKey.id, text)
    return ok(motionPrefs(req.motionKey.id))
  })

  app.get('/api/motion/jobs', { preHandler: guard }, async (req) => {
    const k = req.motionKey
    // owner: every user's films with who/where/cost (the admin panel); everyone else: only their own
    if (req.query?.all === '1' && isOwner(k)) {
      return ok({ jobs: listAllMotionJobs(300).map((j) => { const kk = getKey(j.key_id); return { ...view(j, true), admin: { key: kk ? `${kk.label} · ${kk.prefix}…` : '?', ip: j.ip, cost: +(+j.cost || 0).toFixed(3), error: j.error } } }) })
    }
    return ok({ jobs: listMotionJobs(k.id, 60).map((j) => view(j, true)) })
  })

  const readable = (req, j) => { const k = keyOf(req); const mine = !!(k && (k.id === j.key_id || isOwner(k))); return { mine, ok: mine || !!j.public } }
  app.get('/api/motion/jobs/:id', async (req, reply) => {
    const j = getMotionJob(req.params.id)
    const r = j && readable(req, j)
    if (!j || !r.ok) return bad(reply, 404, 'not_found')
    return ok({ job: view(j, r.mine) })
  })

  app.post('/api/motion/jobs/:id/share', { preHandler: guard }, async (req, reply) => {
    const j = getMotionJob(req.params.id)
    if (!j || (j.key_id !== req.motionKey.id && !isOwner(req.motionKey))) return bad(reply, 404, 'not_found')
    updateMotionJob(j.id, { public: req.body?.public === true ? 1 : 0 })
    return ok({ public: req.body?.public === true })
  })

  // video with Range support (the player seeks), poster as a plain file
  // fixed file names, not a :file param — the global param guard (server.js) allows no dots in params
  const serveFile = (isVideo) => async (req, reply) => {
    const j = getMotionJob(req.params.id)
    if (!j || !readable(req, j).ok) return bad(reply, 404, 'not_found')
    const f = isVideo ? videoPath(j.id) : posterPath(j.id)
    if (!f) return bad(reply, 404, 'not_found')
    const size = statSync(f).size
    reply.header('Cache-Control', 'private, max-age=3600').header('Content-Type', isVideo ? 'video/mp4' : 'image/jpeg').header('Accept-Ranges', 'bytes')
    if (req.query?.dl === '1') reply.header('Content-Disposition', `attachment; filename="motion-${j.id.slice(0, 8)}.${isVideo ? 'mp4' : 'jpg'}"`)
    const m = isVideo && /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''))
    if (m) {
      const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
      const end = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1
      if (start >= size || start > end) return reply.code(416).header('Content-Range', `bytes */${size}`).send()
      reply.code(206).header('Content-Range', `bytes ${start}-${end}/${size}`).header('Content-Length', end - start + 1)
      return reply.send(createReadStream(f, { start, end }))
    }
    reply.header('Content-Length', size)
    return reply.send(createReadStream(f))
  }
  app.get('/api/motion/jobs/:id/video.mp4', serveFile(true))
  app.get('/api/motion/jobs/:id/poster.jpg', serveFile(false))
}
