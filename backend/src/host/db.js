// Minimal key + session store the Motion routes sign in against: keys are random secrets stored as hashes, a session is a
// cookie that points at a key. The key labelled 'owner' is unlimited and sees every film (see motion/index.js).
import { createHash, randomBytes } from 'node:crypto'
import { db } from '../store.js'

db.exec(`CREATE TABLE IF NOT EXISTS motion_keys (id TEXT PRIMARY KEY, key_hash TEXT UNIQUE NOT NULL, label TEXT NOT NULL, prefix TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)`)
db.exec(`CREATE TABLE IF NOT EXISTS motion_sessions (id TEXT PRIMARY KEY, key_id TEXT NOT NULL, expires_at INTEGER NOT NULL)`)

const sha = (s) => createHash('sha256').update(s).digest('hex')
const SESSION_MS = 1000 * 60 * 60 * 24 * 7

export const getKey = (id) => db.prepare('SELECT * FROM motion_keys WHERE id = ?').get(id) || null

/** Creates a key and returns the secret once. label 'owner' = admin. */
export function createKey(label = 'free') {
  const secret = 'cgs_' + randomBytes(24).toString('base64url')
  const id = randomBytes(8).toString('hex')
  db.prepare('INSERT INTO motion_keys (id, key_hash, label, prefix, created_at) VALUES (?, ?, ?, ?, ?)').run(id, sha(secret), label, secret.slice(0, 8), Date.now())
  return { id, secret }
}

export function login(secret) {
  const k = db.prepare('SELECT * FROM motion_keys WHERE key_hash = ? AND revoked = 0').get(sha(String(secret || '').trim()))
  if (!k) return null
  const sid = randomBytes(24).toString('base64url')
  db.prepare('INSERT INTO motion_sessions (id, key_id, expires_at) VALUES (?, ?, ?)').run(sid, k.id, Date.now() + SESSION_MS)
  return { sid, key: k }
}

export function sessionKey(sid) {
  if (!sid) return null
  const s = db.prepare('SELECT * FROM motion_sessions WHERE id = ?').get(sid)
  if (!s || s.expires_at < Date.now()) return null
  const k = getKey(s.key_id)
  return k && !k.revoked ? k : null
}

/** Epoch ms until which the service is closed to non-owners, or 0. Wire to your own schedule if you want closing hours. */
export const closedUntil = () => 0
