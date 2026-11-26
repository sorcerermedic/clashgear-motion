// cg-motion — renders the AI-written films of Motion (your-domain.com/motion).
// Listens on 127.0.0.1:8003 only; the backend reaches it through a private tunnel or reverse proxy.
//
// A film is one JavaScript file (film.js) written against the FILM engine (runtime/engine.js, higgsfield-motion-saas) and
// PAL (runtime/palette.js). Pages are opened in chrome-headless-shell over --remote-debugging-pipe at https://film.local/:
// every request is intercepted (CDP Fetch) and answered from runtime/ or the job folder; everything else fails. No file://,
// no network — the page can't read local files or reach anything, whatever the generated code tries.
//
//   POST /probe/<id>    raw video body (≤80 MB)          → {duration,width,height,fps,cuts,frames:[{t,jpg}]}   (reference video)
//   POST /stills/<id>   {film,width,height,times,scale}   → {frames:[{t,jpg}],errors,qa,console,comp}
//   POST /asset/<id>?name=<file>&kind=image|video  raw body (≤60 MB) → {name,kind,w,h,n,fps,thumbs:[jpg]}  (a user file for the film:
//                       images → PNG ≤2048 px, videos → ≤6 s of JPEG frames at 10 fps ≤960 px; listed in assets/manifest.json)
//   POST /render/<id>   {film,width,height,sub,workers}   → {queued}  (SLOTS renders at once, each pinned to its own cores)
//   GET  /status/<id>   → {state: queued|running|encoding|done|error, progress, frames, total, eta, position, error, errors, took}
//   GET  /result/<id>   → video/mp4        GET /poster/<id> → image/jpeg        DELETE /job/<id>
// Header x-token = MOTION_TOKEN (or the contents of CG_MOTION_TOKEN_FILE).

import http from 'node:http'
import { spawn, execFile } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync, statSync, createReadStream } from 'node:fs'
import { join, resolve, extname, dirname } from 'node:path'
import { cpus } from 'node:os'
import { symlinkSync } from 'node:fs'
import { timingSafeEqual } from 'node:crypto'
import { fileURLToPath } from 'node:url'

// Everything is configurable by environment; the defaults assume this folder holds runtime/ and Chrome is chrome-headless-shell.
const ROOT = process.env.CG_MOTION_ROOT || dirname(fileURLToPath(import.meta.url))
const RT = join(ROOT, 'runtime')
const CHROME = process.env.CG_MOTION_CHROME || join(ROOT, 'chrome', 'chrome-headless-shell')   // path of a chrome-headless-shell binary
const FFMPEG = process.env.CG_MOTION_FFMPEG || '/usr/bin/ffmpeg'   // Ubuntu's full build (tmix for motion blur, scene detection for reference videos)
const FFPROBE = process.env.CG_MOTION_FFPROBE || '/usr/bin/ffprobe'
const WORK = process.env.CG_MOTION_WORK || '/var/lib/cg-motion'
// The shared secret: MOTION_TOKEN, or the first line of CG_MOTION_TOKEN_FILE (default /etc/cg-motion.token).
const TOKEN = (process.env.MOTION_TOKEN || readFileSync(process.env.CG_MOTION_TOKEN_FILE || '/etc/cg-motion.token', 'utf8')).trim()
if (!TOKEN) { console.error('cg-motion: set MOTION_TOKEN (or CG_MOTION_TOKEN_FILE)'); process.exit(1) }
const PORT = Number(process.env.CG_MOTION_PORT || 8003)
const MAX_DUR = 30
const FPS = 30
const WORKERS = Math.max(1, Math.min(12, parseInt(process.env.CG_MOTION_WORKERS || '6', 10)))
// SLOTS renders run at once; with SLOTS > 1 each gets WORKERS/SLOTS browsers pinned (taskset) to its own share of the cores.
// A render may ask for more workers (an admin's own films) and then takes several slots.
const SLOTS = Math.max(1, Math.min(4, parseInt(process.env.CG_MOTION_SLOTS || '1', 10)))
const PER = Math.max(1, Math.floor(WORKERS / SLOTS))
const NCPU = cpus().length
const cpuSet = (slots) => slots.map((i) => { const a = Math.floor(i * NCPU / SLOTS), b = Math.floor((i + 1) * NCPU / SLOTS) - 1; return `${a}-${b}` }).join(',')
const KEEP_MS = 6 * 3600_000

mkdirSync(join(WORK, 'jobs'), { recursive: true })
const ID = /^[a-z0-9]{8,40}$/
const jobDir = (id) => join(WORK, 'jobs', id)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/* ------------------------------------------------------------ headless browser over a pipe */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' }

class Browser {
  constructor(dir, cpus = null) {
    this.dir = dir
    this.profile = join(dir, 'prof-' + Math.random().toString(36).slice(2))
    this.proc = spawn(cpus ? '/usr/bin/taskset' : CHROME, [...(cpus ? ['-c', cpus, CHROME] : []),
      '--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
      '--disable-extensions', '--disable-component-update', '--disable-background-networking', '--disable-sync',
      '--disable-dev-shm-usage', '--force-color-profile=srgb', '--font-render-hinting=none', '--enable-unsafe-swiftshader',
      '--proxy-server=127.0.0.1:9', '--proxy-bypass-list=<-loopback>', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
      '--js-flags=--max-old-space-size=1024', '--remote-debugging-pipe', `--user-data-dir=${this.profile}`, 'about:blank',
    ], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] })
    this.stderr = ''
    this.proc.stdio[2].on('data', (d) => { this.stderr = (this.stderr + d).slice(-2000) })
    this.w = this.proc.stdio[3]; this.r = this.proc.stdio[4]
    this.id = 0; this.pending = new Map(); this.listeners = []; this.buf = ''
    this.dead = false
    this.proc.on('exit', () => { this.dead = true; for (const [, p] of this.pending) p.rej(new Error('browser exited')); this.pending.clear() })
    this.r.on('data', (d) => {
      this.buf += d
      let i
      while ((i = this.buf.indexOf('\0')) >= 0) {
        const raw = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1)
        let m; try { m = JSON.parse(raw) } catch { continue }
        if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result) }
        else this.listeners.forEach((l) => l(m))
      }
    })
    this.console = []
  }
  send(method, params = {}, timeout = 30_000) {
    if (this.dead) return Promise.reject(new Error('browser exited'))
    return new Promise((res, rej) => {
      const id = ++this.id
      const t = setTimeout(() => { this.pending.delete(id); rej(new Error(method + ' timed out')) }, timeout)
      this.pending.set(id, { res: (v) => { clearTimeout(t); res(v) }, rej: (e) => { clearTimeout(t); rej(e) } })
      this.w.write(JSON.stringify({ id, method, params, ...(this.session && !method.startsWith('Target.') ? { sessionId: this.session } : {}) }) + '\0')
    })
  }
  async open(jobPath, width, height) {
    const { targetInfos } = await this.send('Target.getTargets')
    const page = targetInfos.find((t) => t.type === 'page')
    this.session = (await this.send('Target.attachToTarget', { targetId: page.targetId, flatten: true })).sessionId
    this.listeners.push((m) => {
      if (m.sessionId !== this.session) return
      if (m.method === 'Fetch.requestPaused') this.serve(m.params, jobPath).catch(() => {})
      if (m.method === 'Runtime.consoleAPICalled' && this.console.length < 40) this.console.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300))
      if (m.method === 'Runtime.exceptionThrown' && this.console.length < 40) this.console.push('EXC ' + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || '').slice(0, 400))
      if (m.method === 'Page.loadEventFired') this.loaded?.()
    })
    await this.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
    await this.send('Page.enable'); await this.send('Runtime.enable')
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    const loaded = new Promise((r) => { this.loaded = r; setTimeout(r, 20_000) })
    await this.send('Page.navigate', { url: 'https://film.local/job/index.html' })
    await loaded
    let comp = null
    for (let i = 0; i < 80 && !comp; i++) { comp = await this.eval('window.__comp && window.__seek ? window.__comp : null').catch(() => null); if (!comp) await sleep(250) }
    if (!comp) throw new Error('film did not start (no __comp/__seek). ' + this.console.slice(-6).join(' | '))
    await this.eval('document.fonts.ready.then(()=>true)')
    return comp
  }
  // only https://film.local/rt/* (runtime) and /job/* (this job) exist; everything else fails
  async serve(p, jobPath) {
    let file = null
    try {
      const u = new URL(p.request.url)
      if (u.protocol === 'https:' && u.hostname === 'film.local') {
        const [, top, ...rest] = decodeURIComponent(u.pathname).split('/')
        const base = top === 'rt' ? RT : top === 'job' ? jobPath : null
        if (base) { const f = resolve(base, rest.join('/')); if (f.startsWith(base + '/') && existsSync(f) && statSync(f).isFile()) file = f }
      }
    } catch {}
    if (!file) return this.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' })
    return this.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: MIME[extname(file)] || 'application/octet-stream' }, { name: 'Access-Control-Allow-Origin', value: '*' }], body: readFileSync(file).toString('base64') })
  }
  async eval(expr, timeout = 30_000) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, timeout)
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'error').slice(0, 400))
    return r.result?.value
  }
  async shot(t, width, height, { scale = 1, quality = 92 } = {}) {
    await this.eval(`(async()=>{await window.__seek(${t}); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); return 1})()`, 20_000)
    const s = await this.send('Page.captureScreenshot', { format: 'jpeg', quality, clip: { x: 0, y: 0, width, height, scale }, captureBeyondViewport: false }, 90_000)
    return Buffer.from(s.data, 'base64')
  }
  close() { try { this.proc.kill('SIGKILL') } catch {} setTimeout(() => rmSync(this.profile, { recursive: true, force: true }), 500) }
}

/* ------------------------------------------------------------ film page */
// a job's user files live in jobDir(id)/assets (manifest.json + files); stills pages (a sub-folder) get a symlink to it
function assetsJson(dir) {
  try { return JSON.stringify(JSON.parse(readFileSync(join(dir, 'assets', 'manifest.json'), 'utf8'))).replace(/</g, '\\u003c') } catch { return '{}' }
}
function writePage(dir, film, width, height, maxDur = MAX_DUR) {
  mkdirSync(dir, { recursive: true })
  const up = join(dirname(dir), 'assets')
  if (!existsSync(join(dir, 'assets')) && existsSync(join(up, 'manifest.json')) && dirname(dir).startsWith(join(WORK, 'jobs'))) { try { symlinkSync(up, join(dir, 'assets')) } catch {} }
  writeFileSync(join(dir, 'film.js'), film)
  const W = width | 0, H = height | 0
  writeFileSync(join(dir, 'index.html'), `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/rt/fonts/fonts.css">
<style>html,body{margin:0;background:#000;overflow:hidden}
#film{position:relative;overflow:hidden;perspective:2200px;width:${W}px;height:${H}px;background:var(--bg,#111)}
#bg{position:absolute;left:0;top:0}
#world{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;transform-style:preserve-3d}
#grain{position:absolute;inset:-200px;pointer-events:none;opacity:.035;mix-blend-mode:overlay;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
</style></head><body><div id="film"><canvas id="bg"></canvas><div id="world"></div><div id="grain"></div></div>
<style>img[src^="assets/"]:not([data-fit]){object-fit:contain}</style>
<script src="/rt/engine.js"></script><script src="/rt/palette.js"></script>
<script>window.ASSETS=${assetsJson(dir)};FILM.W=${W};FILM.H=${H};FILM.css=function(t){var s=document.createElement('style');s.textContent=t;document.head.appendChild(s);return s};
FILM.asset=function(n){var a=ASSETS[n];if(!a)throw new Error('no asset '+n);return 'assets/'+a.file};
FILM.clip=function(n){var a=ASSETS[n];if(!a||a.kind!=='video')throw new Error('no video asset '+n);return {fps:a.fps,n:a.n,w:a.w,h:a.h,src:function(i){return 'assets/'+a.dir+'/f_'+String(1+Math.max(0,Math.min(a.n-1,i|0))).padStart(4,'0')+'.jpg'}}};
FILM.clipEl=function(parent,n,css){var c=FILM.clip(n),box=FILM.el('div','position:absolute;overflow:hidden;'+(css||''),parent),imgs=[];for(var i=0;i<c.n;i++){var im=document.createElement('img');im.src=c.src(i);im.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;visibility:hidden';box.appendChild(im);imgs.push(im)}var cur=-1;return {el:box,clip:c,set:function(lt,loop){var k=Math.floor(Math.max(0,lt)*c.fps);k=loop===false?Math.min(c.n-1,k):k%c.n;if(k===cur)return;if(cur>=0)imgs[cur].style.visibility='hidden';imgs[k].style.visibility='visible';cur=k}}};
(function(){var urls=[];for(var k in ASSETS){var a=ASSETS[k];if(a.kind==='video'){for(var i=1;i<=a.n;i++)urls.push('assets/'+a.dir+'/f_'+String(i).padStart(4,'0')+'.jpg')}else urls.push('assets/'+a.file)}
var pre=Promise.all(urls.map(function(u){return new Promise(function(r){var im=new Image();im.onload=im.onerror=function(){(im.decode?im.decode().catch(function(){}):Promise.resolve()).then(r)};im.src=u})}));
const s=FILM.start;FILM.start=function(o){o=Object.assign({},o||{});o.W=${W};o.H=${H};o.fps=${FPS};o.dur=Math.max(2,Math.min(${Math.max(2, Math.min(120, maxDur | 0))},+o.dur||10));return pre.then(function(){return s(o)})}})();
window.addEventListener('error',function(e){(FILM.errors||[]).push('script: '+e.message+' @'+(e.lineno||0))});</script>
<script src="film.js"></script></body></html>`)
}

// Runs in the page after a seek: visible text boxes (own text, opacity ≥ .35 up the tree) → overlaps between different lines,
// text cut by the frame edge, and frames with no readable text and almost nothing drawn.
const LAYOUT_QA = `(() => {
  const W = innerWidth, H = innerHeight, out = [], boxes = []
  const vis = (e) => { for (let n = e; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < .35) return false } return true }
  for (const e of document.querySelectorAll('#world *')) {
    const own = [...e.childNodes].filter((c) => c.nodeType === 3 && c.textContent.trim().length > 1).map((c) => c.textContent.trim()).join(' ')
    if (!own || !vis(e)) continue
    const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue
    const fs = parseFloat(getComputedStyle(e).fontSize) || 0
    boxes.push({ e, r, txt: own.slice(0, 40), fs })
    const cut = r.left < -2 || r.top < -2 || r.right > W + 2 || r.bottom > H + 2
    const inside = r.right > 0 && r.bottom > 0 && r.left < W && r.top < H
    if (cut && inside && fs >= 18) out.push('text "' + own.slice(0, 40) + '" is cut by the frame edge')
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j]
    if (a.e.contains(b.e) || b.e.contains(a.e)) continue
    const ix = Math.max(0, Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left)), iy = Math.max(0, Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top))
    const small = Math.min(a.r.width * a.r.height, b.r.width * b.r.height)
    if (ix * iy > .18 * small && Math.max(a.fs, b.fs) >= 16) out.push('text "' + a.txt + '" overlaps "' + b.txt + '"')
  }
  if (!boxes.some((b) => b.fs >= 14 && b.r.right > 0 && b.r.left < W && b.r.bottom > 0 && b.r.top < H)) {
    const n = [...document.querySelectorAll('#world *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width * r.height > 900 && r.right > 0 && r.left < W && r.bottom > 0 && r.top < H && vis(e) }).length
    if (n < 3) out.push('the frame is (almost) empty')
  }
  return out.slice(0, 8)
})()`

/* ------------------------------------------------------------ jobs */
const jobs = new Map() // id -> {state, progress, error, errors, took, t0}
const queue = []
const busySlots = new Set()
let rendering = false
let light = 0 // concurrent stills/probe calls

async function stills(id, { film, width, height, times, scale = 0.5 }) {
  const dir = join(jobDir(id), 'stills-' + Date.now())
  writePage(dir, film, width, height, arguments[1].maxDur)
  const b = new Browser(dir)
  try {
    const comp = await b.open(dir, width, height)
    const frames = [], layout = []
    for (const t of (times || []).slice(0, 12)) {
      frames.push({ t, jpg: (await b.shot(Math.max(0, Math.min(comp.duration - 1e-3, +t || 0)), width, height, { scale, quality: 82 })).toString('base64') })
      const issues = await b.eval(LAYOUT_QA).catch(() => [])
      for (const m of issues || []) layout.push(`t=${t}s: ${m}`)
    }
    const errors = await b.eval('window.__errors ? window.__errors() : []').catch(() => [])
    const qa = await b.eval('window.__qa ? window.__qa() : []').catch(() => [])
    return { comp, frames, errors, qa, layout: layout.slice(0, 30), console: b.console.slice(-12) }
  } finally { b.close(); setTimeout(() => rmSync(dir, { recursive: true, force: true }), 1500) }
}

async function render(id, { film, width, height, sub = 4, maxDur }, slots = [0]) {
  const J = jobs.get(id), dir = jobDir(id), frames = join(dir, 'frames')
  const NW = PER * slots.length, CPUS = SLOTS > 1 ? cpuSet(slots) : null
  rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true })
  writePage(dir, film, width, height, maxDur)
  const SUB = Math.max(1, Math.min(8, sub | 0))
  const bs = Array.from({ length: NW }, () => new Browser(dir, CPUS))
  try {
    const comps = await Promise.all(bs.map((b) => b.open(dir, width, height)))
    const comp = comps[0], N = Math.round(comp.duration * comp.fps)
    const hard = (await bs[0].eval('window.__cues && window.__cues.hard || []').catch(() => [])) || []
    // a real shutter never straddles an edit: sub-frames of a frame stay on its side of a hard cut
    const side = (tc, ts) => { for (const c of hard) { if (tc >= c - 1e-6 && ts < c) return c + 1e-5; if (tc < c - 1e-6 && ts >= c) return c - 1e-4 } return ts }
    let done = 0
    J.state = 'running'; J.total = N; J.started = Date.now(); J.workers = NW
    await Promise.all(bs.map(async (b, w) => {
      for (let n = w; n < N; n += NW) {
        if (J.cancel) throw new Error('cancelled')
        for (let k = 0; k < SUB; k++) {
          const t = SUB > 1 ? side(n / comp.fps, Math.max(0, (n + 0.5 * ((k + 0.5) / SUB - 0.5)) / comp.fps)) : n / comp.fps
          writeFileSync(join(frames, `s_${String(n * SUB + k).padStart(7, '0')}.jpg`), await b.shot(t, width, height))
        }
        done++; J.progress = done / N; J.frames = done
      }
    }))
    J.errors = (await bs[0].eval('window.__errors ? window.__errors() : []').catch(() => [])) || []
    bs.forEach((b) => b.close())
    J.state = 'encoding'
    const vf = SUB > 1 ? [`tmix=frames=${SUB}`, `select='not(mod(n+1\\,${SUB}))'`, `setpts=N/(${comp.fps}*TB)`].join(',') : 'null'
    await run(CPUS ? '/usr/bin/taskset' : FFMPEG, [...(CPUS ? ['-c', CPUS, FFMPEG] : []), '-y', '-v', 'error', '-framerate', String(comp.fps * SUB), '-i', join(frames, 's_%07d.jpg'), '-vf', vf, '-r', String(comp.fps),
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(dir, 'out.mp4')], 600_000)
    await run(FFMPEG, ['-y', '-v', 'error', '-ss', String((comp.duration * 0.6).toFixed(2)), '-i', join(dir, 'out.mp4'), '-frames:v', '1', '-q:v', '3', join(dir, 'poster.jpg')], 60_000)
    rmSync(frames, { recursive: true, force: true })
    J.state = 'done'; J.progress = 1; J.took = Date.now() - J.t0; J.comp = comp
  } finally { bs.forEach((b) => b.close()); rmSync(frames, { recursive: true, force: true }) }
}

function run(bin, args, timeout) {
  return new Promise((res, rej) => execFile(bin, args, { timeout, maxBuffer: 32 * 1024 * 1024 }, (e, out, err) => (e ? rej(new Error((err || e.message).slice(-600))) : res(String(out)))))
}

const ASSET_NAME = /^[a-z0-9][a-z0-9_-]{0,39}$/
async function asset(id, name, kind, buf) {
  const dir = join(jobDir(id), 'assets'); mkdirSync(dir, { recursive: true })
  const mf = join(dir, 'manifest.json'), man = existsSync(mf) ? JSON.parse(readFileSync(mf, 'utf8')) : {}
  if (Object.keys(man).length >= 12 && !man[name]) throw new Error('too_many_assets')
  const tmp = join(dir, `.in-${name}`); writeFileSync(tmp, buf)
  try {
    const info = JSON.parse(await run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_streams', tmp], 30_000))
    const v = (info.streams || []).find((s) => s.codec_type === 'video'); if (!v) throw new Error('not_media')
    const thumbs = []
    if (kind === 'image') {
      const file = `${name}.png`
      await run(FFMPEG, ['-y', '-v', 'error', '-i', tmp, '-frames:v', '1', '-vf', "scale='min(2048,iw)':-2:flags=lanczos", join(dir, file)], 60_000)
      const p = JSON.parse(await run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_streams', join(dir, file)], 30_000)).streams[0]
      await run(FFMPEG, ['-y', '-v', 'error', '-i', join(dir, file), '-vf', "scale='min(512,iw)':-2", '-q:v', '4', join(dir, `.t-${name}.jpg`)], 30_000)
      thumbs.push(readFileSync(join(dir, `.t-${name}.jpg`)).toString('base64'))
      man[name] = { kind, file, w: p.width, h: p.height }
    } else {
      rmSync(join(dir, name), { recursive: true, force: true }); mkdirSync(join(dir, name))
      await run(FFMPEG, ['-y', '-v', 'error', '-t', '6', '-i', tmp, '-an', '-vf', "fps=10,scale='min(960,iw)':-2", '-q:v', '3', join(dir, name, 'f_%04d.jpg')], 120_000)
      const fr = readdirSync(join(dir, name)).filter((x) => x.endsWith('.jpg')).sort(); if (!fr.length) throw new Error('no_frames')
      const p = JSON.parse(await run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_streams', join(dir, name, fr[0])], 30_000)).streams[0]
      for (const k of [0, Math.floor(fr.length / 2), fr.length - 1]) thumbs.push(readFileSync(join(dir, name, fr[k])).toString('base64'))
      man[name] = { kind, dir: name, fps: 10, n: fr.length, w: p.width, h: p.height }
    }
    writeFileSync(mf, JSON.stringify(man))
    return { name, ...man[name], thumbs }
  } finally { rmSync(tmp, { force: true }); rmSync(join(dir, `.t-${name}.jpg`), { force: true }) }
}

async function probe(id, buf) {
  const dir = jobDir(id); mkdirSync(dir, { recursive: true })
  const f = join(dir, 'ref.bin'); writeFileSync(f, buf)
  try {
    const info = JSON.parse(await run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', f], 30_000))
    const v = (info.streams || []).find((s) => s.codec_type === 'video')
    if (!v) throw new Error('no video stream')
    const duration = Math.min(+info.format?.duration || +v.duration || 0, 600)
    const [a, b] = String(v.r_frame_rate || '30/1').split('/').map(Number)
    const span = Math.min(duration, 60)
    // cuts: ffmpeg scene score > .3 in the first minute
    const log = await new Promise((res) => execFile(FFMPEG, ['-v', 'info', '-t', String(span), '-i', f, '-an', '-vf', "scale=320:-2,select='gt(scene,0.3)',showinfo", '-f', 'null', '-'], { timeout: 120_000, maxBuffer: 32 * 1024 * 1024 }, (e, o, err) => res(String(err || ''))))
    const cuts = [...log.matchAll(/pts_time:([0-9.]+)/g)].map((m) => +(+m[1]).toFixed(2)).slice(0, 40)
    // frame by frame: contact sheets of every 0.1 s over the first 30 s, 6×4 tiles each
    const sheetSpan = Math.min(span, 30), sheets = []
    await run(FFMPEG, ['-y', '-v', 'error', '-t', String(sheetSpan), '-i', f, '-an', '-vf', 'fps=10,scale=320:-2,tile=6x4', '-q:v', '5', join(dir, 'sheet_%03d.jpg')], 180_000).catch(() => null)
    for (const x of readdirSync(dir).filter((n) => /^sheet_\d+\.jpg$/.test(n)).sort()) {
      const k = parseInt(x.slice(6), 10) - 1
      sheets.push({ t0: +(k * 2.4).toFixed(1), t1: +Math.min(sheetSpan, k * 2.4 + 2.3).toFixed(1), cols: 6, rows: 4, step: 0.1, jpg: readFileSync(join(dir, x)).toString('base64') })
    }
    // plus single frames at full detail: about one a second and just after every cut (≤24)
    const times = new Set(), step = Math.max(1, span / 20)
    for (let t = step / 2; t < span; t += step) times.add(+t.toFixed(2))
    cuts.slice(0, 12).forEach((c) => times.add(+Math.min(span - 0.05, c + 0.12).toFixed(2)))
    const frames = []
    for (const t of [...times].sort((x, y) => x - y).slice(0, 24)) {
      const out = join(dir, `ref_${t}.jpg`)
      await run(FFMPEG, ['-y', '-v', 'error', '-ss', String(t), '-i', f, '-frames:v', '1', '-vf', 'scale=768:-2', '-q:v', '4', out], 30_000).catch(() => null)
      if (existsSync(out)) frames.push({ t, jpg: readFileSync(out).toString('base64') })
    }
    return { duration, width: v.width, height: v.height, fps: b ? +(a / b).toFixed(2) : null, cuts, frames, sheets }
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

function pump() {
  for (;;) {
    const next = queue[0]; if (!next) break
    const need = Math.min(SLOTS, Math.max(1, Math.ceil((+next.body.workers || PER) / PER)))
    const free = [...Array(SLOTS).keys()].filter((i) => !busySlots.has(i))
    if (free.length < need) break
    queue.shift()
    const slots = free.slice(0, need); slots.forEach((i) => busySlots.add(i)); rendering = true
    const J = jobs.get(next.id)
    render(next.id, next.body, slots).catch((e) => { J.state = 'error'; J.error = String(e?.message || e).slice(0, 600) })
      .finally(() => { slots.forEach((i) => busySlots.delete(i)); rendering = busySlots.size > 0; setImmediate(pump) })
  }
}

// finished renders are swept after KEEP_MS (the backend copies them right away)
setInterval(() => {
  const now = Date.now()
  for (const [id, J] of jobs) if (now - J.t0 > KEEP_MS && J.state !== 'running') { jobs.delete(id); rmSync(jobDir(id), { recursive: true, force: true }) }
  try { for (const d of readdirSync(join(WORK, 'jobs'))) if (!jobs.has(d) && now - statSync(jobDir(d)).mtimeMs > KEEP_MS) rmSync(jobDir(d), { recursive: true, force: true }) } catch {}
}, 600_000).unref()

/* ------------------------------------------------------------ http */
const authed = (req) => { const t = Buffer.from(String(req.headers['x-token'] || '')), k = Buffer.from(TOKEN); return t.length === k.length && timingSafeEqual(t, k) }
const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)) }
const body = (req, max) => new Promise((res, rej) => { const parts = []; let n = 0; req.on('data', (d) => { n += d.length; if (n > max) { rej(new Error('too_large')); req.destroy() } else parts.push(d) }); req.on('end', () => res(Buffer.concat(parts))); req.on('error', rej) })
const filmOk = (b) => typeof b.film === 'string' && b.film.length > 20 && b.film.length < 400_000 && [[1920, 1080], [1080, 1920], [1080, 1080], [1440, 1080]].some(([w, h]) => w === b.width && h === b.height)

http.createServer(async (req, res) => {
  try {
    if (!authed(req)) return send(res, 401, { error: 'unauthorized' })
    const [, verb, id] = req.url.split('?')[0].split('/')
    if (verb === 'health') return send(res, 200, { ok: true, rendering, queue: queue.length, workers: WORKERS, slots: SLOTS, busy: busySlots.size })
    if (!ID.test(id || '')) return send(res, 400, { error: 'bad_id' })
    if (req.method === 'POST' && verb === 'probe') {
      if (light >= 3) return send(res, 429, { error: 'busy' })
      light++
      try { return send(res, 200, await probe(id, await body(req, 80 * 1024 * 1024))) } finally { light-- }
    }
    if (req.method === 'POST' && verb === 'asset') {
      const q = new URL(req.url, 'http://x').searchParams, name = q.get('name') || '', kind = q.get('kind')
      if (!ASSET_NAME.test(name) || !['image', 'video'].includes(kind)) return send(res, 400, { error: 'bad_asset' })
      if (light >= 3) return send(res, 429, { error: 'busy' })
      light++
      try { return send(res, 200, await asset(id, name, kind, await body(req, 60 * 1024 * 1024))) } catch (e) { return send(res, 422, { error: String(e?.message || e).slice(0, 300) }) } finally { light-- }
    }
    if (req.method === 'POST' && verb === 'stills') {
      const b = JSON.parse(await body(req, 1024 * 1024))
      if (!filmOk(b)) return send(res, 400, { error: 'bad_film' })
      if (light >= 3) return send(res, 429, { error: 'busy' })
      light++
      try { return send(res, 200, await stills(id, b)) } catch (e) { return send(res, 422, { error: String(e?.message || e).slice(0, 800) }) } finally { light-- }
    }
    if (req.method === 'POST' && verb === 'render') {
      const b = JSON.parse(await body(req, 1024 * 1024))
      if (!filmOk(b)) return send(res, 400, { error: 'bad_film' })
      if (jobs.get(id)?.state === 'running' || jobs.get(id)?.state === 'queued') return send(res, 409, { error: 'already' })
      jobs.set(id, { state: 'queued', progress: 0, t0: Date.now() })
      queue.push({ id, body: b }); setImmediate(pump)
      return send(res, 202, { queued: true, position: queue.length })
    }
    if (req.method === 'GET' && verb === 'status') {
      const J = jobs.get(id); if (!J) return send(res, 404, { error: 'not_found' })
      const eta = J.state === 'running' && J.frames > 4 ? Math.round((Date.now() - J.started) / J.frames * (J.total - J.frames) / 1000) : null
      return send(res, 200, { state: J.state, progress: J.progress, frames: J.frames || 0, total: J.total || 0, eta, workers: J.workers || null, error: J.error || null, errors: J.errors || [], took: J.took || null, position: queue.findIndex((q) => q.id === id) + 1 })
    }
    if (req.method === 'GET' && (verb === 'result' || verb === 'poster')) {
      const f = join(jobDir(id), verb === 'result' ? 'out.mp4' : 'poster.jpg')
      if (!existsSync(f)) return send(res, 404, { error: 'not_found' })
      res.writeHead(200, { 'content-type': verb === 'result' ? 'video/mp4' : 'image/jpeg', 'content-length': statSync(f).size })
      return createReadStream(f).pipe(res)
    }
    if (req.method === 'DELETE' && verb === 'job') {
      const J = jobs.get(id); if (J) J.cancel = true
      const qi = queue.findIndex((q) => q.id === id); if (qi >= 0) queue.splice(qi, 1)
      if (!J || J.state !== 'running') { jobs.delete(id); rmSync(jobDir(id), { recursive: true, force: true }) }
      return send(res, 200, { ok: true })
    }
    return send(res, 404, { error: 'no_route' })
  } catch (e) { return send(res, 500, { error: String(e?.message || e).slice(0, 400) }) }
}).listen(PORT, '127.0.0.1', () => console.log('cg-motion on 127.0.0.1:' + PORT, 'workers', WORKERS))
