import { ApiError } from './api'
import { turnstileToken } from './turnstile'

// Motion (/api/motion/*). Sign-in is a bearer key exchanged for the cg_motion cookie; new films and revisions from free keys
// carry a Turnstile token (action "motion").

export type MotionAspect = '16:9' | '9:16' | '1:1'
export type MotionStage = 'queued' | 'reference' | 'assets' | 'writing' | 'checking' | 'fixing' | 'queued_render' | 'rendering' | 'done' | 'error'
export type MotionLog = { t: number; k: string; info?: Record<string, any> }
export type MotionDetail = { state: string; frames: number; total: number; eta: number | null; position: number; workers: number | null }
export type MotionJob = {
  id: string; parent_id: string | null; prompt: string; aspect: MotionAspect; dur: number; has_ref: boolean
  status: 'running' | 'done' | 'error'; stage: MotionStage; progress: number; error: string | null
  title: string | null; concept: string | null; beats: { t: number; what: string }[]
  palette: { seed?: string; mood?: string; scheme?: string } | null
  has_video: boolean; public: boolean; mine: boolean; created_at: number; finished_at: number | null
  assets: { name: string; kind: 'image' | 'video'; orig?: string }[]; log: MotionLog[]; detail: MotionDetail | null
  admin?: { key: string; ip: string | null; cost: number; error: string | null }
}
export type MotionInfo = {
  ready: boolean; aspects: MotionAspect[]; durations: number[]; max_prompt: number; max_ref_bytes: number
  turnstile_site_key: string | null; authed: boolean; owner: boolean; open?: boolean; closed_until?: number | null
  usage: { new_left: number; total_left: number } | null
  ref_required?: boolean; max_assets?: number; max_image_bytes?: number; max_video_bytes?: number; max_upload_bytes?: number
  max_instructions?: number; public?: boolean; maintenance?: boolean
}

async function call<T = unknown>(path: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: opts.method || (opts.body || opts.form ? 'POST' : 'GET'),
    credentials: 'include',
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.form ?? (opts.body ? JSON.stringify(opts.body) : undefined),
  })
  let json: any = null
  try { json = await res.json() } catch { /* non-JSON */ }
  if (!res.ok || !json?.ok) {
    if (json?.error === 'vpn_blocked') window.dispatchEvent(new CustomEvent('cg-vpn-blocked', { detail: json.vpn }))
    throw new ApiError(json?.message || json?.error || `HTTP ${res.status}`, res.status, json?.error, json)
  }
  return json.data as T
}

const human = async (info: MotionInfo | null) => (info?.turnstile_site_key && !info.owner ? turnstileToken(info.turnstile_site_key, 'motion') : null)

export const motionApi = {
  info: () => call<MotionInfo>('/motion/info'),
  create: async (info: MotionInfo | null, p: { prompt: string; aspect: MotionAspect; dur: number; ref?: File | null; assets?: File[] }) => {
    const form = new FormData()
    form.append('prompt', p.prompt)
    form.append('aspect', p.aspect)
    form.append('dur', String(p.dur))
    const tok = await human(info)
    if (tok) form.append('cf_token', tok)
    if (p.ref) form.append('ref', p.ref, p.ref.name)
    for (const a of p.assets || []) form.append('asset', a, a.name)
    return call<{ id: string }>('/motion/jobs', { form })
  },
  revise: async (info: MotionInfo | null, id: string, instruction: string) =>
    call<{ id: string }>(`/motion/jobs/${id}/revise`, { body: { instruction, cf_token: await human(info) } }),
  job: (id: string) => call<{ job: MotionJob }>(`/motion/jobs/${id}`).then((r) => r.job),
  list: () => call<{ jobs: MotionJob[] }>('/motion/jobs').then((r) => r.jobs),
  listAll: () => call<{ jobs: MotionJob[] }>('/motion/jobs?all=1').then((r) => r.jobs),
  prefs: () => call<{ instructions: string; updated_at: number | null }>('/motion/prefs'),
  savePrefs: (instructions: string) => call<{ instructions: string; updated_at: number | null }>('/motion/prefs', { method: 'PUT', body: { instructions } }),
  share: (id: string, on: boolean) => call<{ public: boolean }>(`/motion/jobs/${id}/share`, { body: { public: on } }),
  videoUrl: (id: string, dl = false) => `/api/motion/jobs/${id}/video.mp4${dl ? '?dl=1' : ''}`,
  posterUrl: (id: string) => `/api/motion/jobs/${id}/poster.jpg`,
}
