// Motion storage: one row per film (a revision is a new row whose parent_id is the film it changes).

import { randomBytes } from 'node:crypto'
import { db } from '../store.js'

db.exec(`CREATE TABLE IF NOT EXISTS motion_jobs (
  id TEXT PRIMARY KEY,
  key_id TEXT NOT NULL,
  parent_id TEXT,
  ip TEXT,
  prompt TEXT NOT NULL,
  aspect TEXT NOT NULL,
  dur REAL NOT NULL,
  has_ref INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  stage TEXT,
  progress REAL NOT NULL DEFAULT 0,
  error TEXT,
  plan_json TEXT,
  film TEXT,
  cost REAL NOT NULL DEFAULT 0,
  public INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  finished_at INTEGER
)`)
// 2026-11-09: user files (assets JSON, files kept under data/motion/assets/<asset_root>), the live process log and render detail
for (const [col, type] of [['assets', 'TEXT'], ['asset_root', 'TEXT'], ['log', 'TEXT'], ['detail', 'TEXT']]) {
  try { db.exec(`ALTER TABLE motion_jobs ADD COLUMN ${col} ${type}`) } catch {}
}
// a key's standing instructions for Vesper
db.exec(`CREATE TABLE IF NOT EXISTS motion_prefs (key_id TEXT PRIMARY KEY, instructions TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL)`)
db.exec('CREATE INDEX IF NOT EXISTS motion_jobs_key ON motion_jobs (key_id, created_at)')
db.exec('CREATE INDEX IF NOT EXISTS motion_jobs_ip ON motion_jobs (ip, created_at)')

const now = () => Date.now()
const ins = db.prepare(`INSERT INTO motion_jobs (id, key_id, parent_id, ip, prompt, aspect, dur, has_ref, status, stage, created_at, assets, asset_root, log)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'running', 'queued', ?, ?, ?, '[]')`)
export const newMotionId = () => randomBytes(12).toString('hex')
export function createMotionJob({ id = newMotionId(), keyId, parentId = null, ip, prompt, aspect, dur, hasRef, assets = [], assetRoot = null }) {
  ins.run(id, keyId, parentId, ip, prompt, aspect, dur, hasRef ? 1 : 0, now(), JSON.stringify(assets), assetRoot)
  return id
}
// the live process log the job page shows: [{t, k, info}]
export function logMotion(id, k, info = null) {
  const j = get.get(id); if (!j) return
  let log = []; try { log = JSON.parse(j.log || '[]') } catch {}
  log.push({ t: now(), k, ...(info ? { info } : {}) })
  db.prepare('UPDATE motion_jobs SET log = ? WHERE id = ?').run(JSON.stringify(log.slice(-40)), id)
}
const getPrefs = db.prepare('SELECT instructions, updated_at FROM motion_prefs WHERE key_id = ?')
const setPrefsQ = db.prepare(`INSERT INTO motion_prefs (key_id, instructions, updated_at) VALUES (?, ?, ?)
  ON CONFLICT(key_id) DO UPDATE SET instructions = excluded.instructions, updated_at = excluded.updated_at`)
export const motionPrefs = (keyId) => getPrefs.get(keyId) || { instructions: '', updated_at: null }
export const setMotionPrefs = (keyId, instructions) => setPrefsQ.run(keyId, instructions, now())
const get = db.prepare('SELECT * FROM motion_jobs WHERE id = ?')
export const getMotionJob = (id) => get.get(id) || null
const list = db.prepare('SELECT * FROM motion_jobs WHERE key_id = ? ORDER BY created_at DESC LIMIT ?')
export const listMotionJobs = (keyId, n = 50) => list.all(keyId, n)
const listAll = db.prepare('SELECT * FROM motion_jobs ORDER BY created_at DESC LIMIT ?')
export const listAllMotionJobs = (n = 200) => listAll.all(n)

const COLS = new Set(['status', 'stage', 'progress', 'error', 'plan_json', 'film', 'finished_at', 'public', 'detail'])
export function updateMotionJob(id, fields) {
  const keys = Object.keys(fields).filter((k) => COLS.has(k))
  if (!keys.length) return
  db.prepare(`UPDATE motion_jobs SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => fields[k]), id)
}
const addCostQ = db.prepare('UPDATE motion_jobs SET cost = cost + ? WHERE id = ?')
export const addMotionCost = (id, usd) => addCostQ.run(usd, id)

// Limits: films started (new + revisions) and dollars spent, per key, per IP and for everyone, over the last 24 h.
// films that failed on our side don't use up the user's day; a refusal still counts
const COUNTS = "(status != 'error' OR error = 'refused')"
const dayKey = db.prepare(`SELECT COALESCE(SUM(CASE WHEN ${COUNTS} THEN 1 ELSE 0 END), 0) n, COALESCE(SUM(cost), 0) usd FROM motion_jobs WHERE key_id = ? AND created_at > ?`)
const dayIp = db.prepare(`SELECT COALESCE(SUM(CASE WHEN ${COUNTS} THEN 1 ELSE 0 END), 0) n, COALESCE(SUM(cost), 0) usd FROM motion_jobs WHERE ip = ? AND created_at > ?`)
const dayAll = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(cost), 0) usd FROM motion_jobs WHERE created_at > ?')
const dayKeyNew = db.prepare(`SELECT COUNT(*) n FROM motion_jobs WHERE key_id = ? AND parent_id IS NULL AND created_at > ? AND ${COUNTS}`)
const dayIpNew = db.prepare(`SELECT COUNT(*) n FROM motion_jobs WHERE ip = ? AND parent_id IS NULL AND created_at > ? AND ${COUNTS}`)
export const motionUsage = (keyId, ip) => {
  const since = now() - 86400_000
  return { key: dayKey.get(keyId, since), keyNew: dayKeyNew.get(keyId, since).n, ipNew: dayIpNew.get(ip, since).n, ip: dayIp.get(ip, since), all: dayAll.get(since) }
}
const running = db.prepare("SELECT * FROM motion_jobs WHERE status = 'running'")
export const runningMotionJobs = () => running.all()
