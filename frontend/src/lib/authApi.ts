import { ApiError } from './api'
import { turnstileToken } from './turnstile'

// The sign-in surface the Motion page needs: log in with a key, mint a free key, read the session.
// Host apps replace this with their own auth; Motion only calls these three.

async function call<T = unknown>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: body ? 'POST' : 'GET',
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  let json: any = null
  try { json = await res.json() } catch { /* non-JSON */ }
  if (!res.ok || !json?.ok) throw new ApiError(json?.message || json?.error || `HTTP ${res.status}`, res.status, json?.error, json)
  return json.data as T
}

let siteKey: Promise<string | null> | null = null
const turnstileKey = () => (siteKey ||= fetch('/api/motion/info').then((r) => r.json()).then((j) => j?.data?.turnstile_site_key || null).catch(() => { siteKey = null; return null }))

export type AuthSession = { authed: boolean; label?: string }

export const authApi = {
  login: (key: string) => call<{ authed: boolean }>('/auth/login', { key }),
  newKey: async () => {
    const k = await turnstileKey()
    return call<{ key: string; quota: number }>('/auth/keys/new', { cf_token: k ? await turnstileToken(k, 'key') : null })
  },
  session: () => call<AuthSession>('/auth/session'),
}
