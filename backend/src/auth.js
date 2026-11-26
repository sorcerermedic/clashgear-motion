// The three sign-in routes the Motion page calls (/api/auth/login, /keys/new, /session). Replace with your own auth.
import { createKey, login, sessionKey } from './host/db.js'

const ok = (data) => ({ ok: true, data })

export function registerAuth(app) {
  const cookie = (reply, sid) => reply.setCookie('cg_motion', sid, { path: '/', httpOnly: true, sameSite: 'lax', secure: process.env.INSECURE_COOKIES !== '1', maxAge: 60 * 60 * 24 * 7 })
  app.post('/api/auth/login', async (req, reply) => {
    const r = login(req.body?.key)
    if (!r) return reply.code(401).send({ ok: false, error: 'invalid_key' })
    cookie(reply, r.sid)
    return ok({ authed: true })
  })
  app.post('/api/auth/keys/new', async (req, reply) => {
    const { secret } = createKey('free')
    const r = login(secret)
    cookie(reply, r.sid)
    return ok({ key: secret, quota: 1 })
  })
  app.get('/api/auth/session', async (req) => {
    const k = sessionKey(req.cookies?.cg_motion)
    return ok({ authed: !!k, label: k?.label })
  })
}
