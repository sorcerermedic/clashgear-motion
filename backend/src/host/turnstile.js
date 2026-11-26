// Cloudflare Turnstile check. Without TURNSTILE_SITE_KEY + TURNSTILE_SECRET it is off and every token passes.
export const TURNSTILE_SITE_KEY = process.env.TURNSTILE_SITE_KEY || ''
const SECRET = process.env.TURNSTILE_SECRET || ''
export const turnstileOn = () => !!(TURNSTILE_SITE_KEY && SECRET)

export async function checkTurnstile(token, ip, action) {
  if (!turnstileOn()) return 'ok'
  if (!token) return 'missing'
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: SECRET, response: String(token), remoteip: String(ip || '') }),
    })
    const j = await r.json()
    return j.success && (!j.action || j.action === action) ? 'ok' : 'failed'
  } catch {
    return 'error'
  }
}
