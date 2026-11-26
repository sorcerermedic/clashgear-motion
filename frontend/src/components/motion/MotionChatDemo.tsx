// Motion hero demo, played in code like an AI chat demo: a macOS cursor drops a reference
// video into the composer, types the request and sends it; the agent works through a live process tree (21st.dev
// "AI Agent Response" rail: plan → palette → film.js → frame check → render) and answers with the finished video.
// It starts in view, replays after a pause, and with reduced motion shows the finished conversation.
import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion'
import { FileVideo, RotateCcw } from 'lucide-react'
import { AiAvatar } from '@/components/ui/ai-avatar'
import { LiquidInput } from '@/components/ui/liquid-input'
import { LiveTrace, type TraceNode } from '@/components/ui/ai-agent-response'
import { TextShimmer } from '@/components/ui/text-shimmer'
import { LookingAvatar, Pointer } from '@/components/host/AiChatDemo'
import { VideoPlayer, VideoPlayerControls, VideoPlayerFullscreen, VideoPlayerPlay, VideoPlayerSeek, VideoPlayerTime, VideoPlayerVideo, VideoPlayerVolume } from '@/components/ui/video-player'

const LIME = '#D1FE17'
const SPRING = { type: 'spring' as const, bounce: 0, duration: 0.5 }
type Phase = 'idle' | 'enter' | 'drag' | 'drop' | 'focus' | 'click' | 'type' | 'aim' | 'press' | 'work' | 'answer' | 'done'

export type MotionDemoCase = { prompt: string; ref: string; reply: string; video: string; poster: string }

// The agent's run as a process tree; each step runs for `ms`, the last one ticks a frame counter.
const STEPS: (Omit<TraceNode, 'id' | 'status'> & { ms: number })[] = [
  { kind: 'thought', label: 'Planlama', ms: 2200, text: 'Referansın 14 kesmesine sadık kal: yıldız → Vesper → "Bir fikrim var" → cihazlar → prompt → kod → sonuçlar → düzenleme → kapanış kartı. Kahraman nesne baştan sona Vesper.' },
  { kind: 'read', label: 'Referans inceleniyor', file: 'referans.mp4', ms: 1300, details: ['53 sn · 14 kesme bulundu', 'yazı animasyonları, imleç ve kamera itmeleri'] },
  { kind: 'tool', label: 'Palet türetildi', detail: 'seed #D1FE17 · enerjik · koyu', ms: 900, details: ['vurgu ≤ %7 · ikinci renk 150° uzakta', 'metin 12:1 · vurgu yazısı 4,5:1'] },
  { kind: 'exec', label: 'Film kodlanıyor', command: 'write film.js', ms: 2600, output: '29 çekim · lime şerit dünyası · cihaz mockup’ları\nimleç yolu · 4 yazı animasyonu · bitiş kartı' },
  { kind: 'search', label: 'Kareler kontrol edildi', detail: 'referansla 29 zaman kodu', ms: 1500, details: ['okunabilirlik ✓  kontrast ✓  kesmeler ✓', '3 düzeltme: tıklama 41,0 sn, yazı hızı, liste geçişi'] },
  { kind: 'exec', label: 'Render', command: 'render --fps 30 --motion-blur 4', ms: 2800, output: '1590/1590 kare · 1920×1080 · H.264' },
]

export function MotionChatDemo({ demo }: { demo: MotionDemoCase }) {
  const reduce = useReducedMotion()
  const boxRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLDivElement>(null)
  const sendRef = useRef<HTMLSpanElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const cursorRef = useRef<HTMLDivElement>(null)
  const inView = useInView(boxRef, { margin: '-10% 0px' })

  const [phase, setPhase] = useState<Phase>('idle')
  const [run, setRun] = useState(0)
  const [typed, setTyped] = useState('')
  const [attached, setAttached] = useState(false)
  const [sent, setSent] = useState(false)
  const [nodes, setNodes] = useState<TraceNode[]>([])
  const [frames, setFrames] = useState(0)
  const [replyWords, setReplyWords] = useState(0)
  const [cursor, setCursor] = useState<{ x: string; y: string; visible: boolean }>({ x: '92%', y: '108%', visible: false })

  // where Vesper looks: the visitor's mouse if it moved recently, otherwise the demo cursor, otherwise the newest message
  const mouse = useRef<{ p: { x: number; y: number }; at: number }>({ p: { x: 0, y: 0 }, at: -1e9 })
  const lookTarget = useRef<(() => { x: number; y: number } | null) | null>(null)
  lookTarget.current = () => {
    if (performance.now() - mouse.current.at < 2500) return mouse.current.p
    const c = cursorRef.current?.getBoundingClientRect()
    if (c && cursor.visible) return { x: c.left, y: c.top }
    const sc = scrollRef.current?.getBoundingClientRect()
    return sc ? { x: sc.left + sc.width / 2, y: sc.bottom } : null
  }
  useEffect(() => {
    const onMove = (e: PointerEvent) => { mouse.current = { p: { x: e.clientX, y: e.clientY }, at: performance.now() } }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  const at = useCallback((el: Element | null, fx = 0.5, fy = 0.5) => {
    const box = boxRef.current?.getBoundingClientRect(), r = el?.getBoundingClientRect()
    if (!box || !r || !box.width) return { x: '50%', y: '50%' }
    return { x: `${(((r.left - box.left) + r.width * fx) / box.width) * 100}%`, y: `${(((r.top - box.top) + r.height * fy) / box.height) * 100}%` }
  }, [])

  const done = (s: (typeof STEPS)[number], i: number): TraceNode => ({ ...s, id: String(i), status: 'done', durationMs: s.ms })
  const replyTotal = demo.reply.split(' ').length

  useEffect(() => {
    if (reduce) {
      setSent(true); setNodes(STEPS.map(done)); setFrames(1590); setReplyWords(replyTotal); setPhase('done')
      return
    }
    if (!inView) return
    let alive = true
    const timers: number[] = []
    const wait = (ms: number) => new Promise<void>((r) => { timers.push(window.setTimeout(r, ms)) })
    ;(async () => {
      setTyped(''); setAttached(false); setSent(false); setNodes([]); setFrames(0); setReplyWords(0)
      setCursor({ x: '92%', y: '108%', visible: false }); setPhase('idle')
      await wait(900); if (!alive) return
      setPhase('enter'); setCursor({ x: '96%', y: '96%', visible: true })
      await wait(500); if (!alive) return
      setPhase('drag'); setCursor({ ...at(inputRef.current, 0.45, 0.45), visible: true })
      await wait(1150); if (!alive) return
      setPhase('drop'); setAttached(true)
      await wait(550); if (!alive) return
      setPhase('focus'); setCursor({ ...at(textRef.current, 0.28, 0.5), visible: true })
      await wait(700); if (!alive) return
      setPhase('click')
      await wait(180); if (!alive) return
      setPhase('type')
      for (let i = 1; i <= demo.prompt.length; i++) { setTyped(demo.prompt.slice(0, i)); await wait(18 + Math.random() * 26); if (!alive) return }
      await wait(300); if (!alive) return
      setPhase('aim'); setCursor({ ...at(sendRef.current, 0.5, 0.55), visible: true })
      await wait(750); if (!alive) return
      setPhase('press')
      await wait(220); if (!alive) return
      setSent(true); setTyped(''); setAttached(false)
      setPhase('work'); setCursor((c) => ({ ...c, x: '80%', y: '62%' }))
      await wait(600); if (!alive) return
      // the process tree: each step runs, then settles with its duration; the render counts frames
      for (let i = 0; i < STEPS.length; i++) {
        const s = STEPS[i]
        setNodes((n) => [...n.slice(0, i), { ...s, id: String(i), status: 'running' }])
        if (i === STEPS.length - 1) {
          for (let f = 0; f <= 1590; f += 53) { setFrames(f); await wait(s.ms / 30); if (!alive) return }
        } else { await wait(s.ms); if (!alive) return }
        setNodes((n) => [...n.slice(0, i), done(s, i)])
        await wait(160); if (!alive) return
      }
      await wait(400); if (!alive) return
      setPhase('answer'); setCursor((c) => ({ ...c, visible: false }))
      for (let k = 1; k <= replyTotal; k++) { setReplyWords(k); await wait(40 + Math.random() * 40); if (!alive) return }
      setPhase('done')
      await wait(16000); if (!alive) return
      setRun((n) => n + 1)
    })()
    return () => { alive = false; timers.forEach(clearTimeout) }
  }, [inView, run, reduce, at, demo.prompt, replyTotal])

  useEffect(() => { const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight }, [nodes, frames, replyWords, sent, phase])

  const working = phase === 'work'
  const answering = phase === 'answer' || phase === 'done'
  const shown = nodes.map((n, i) => (i === STEPS.length - 1 && n.status === 'running' ? { ...n, output: `${frames}/1590 kare · hareket bulanıklığı ×4` } : n))

  return (
    <div ref={boxRef} className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-black/55 p-4 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-5">
      <div className="flex items-center gap-3 border-b border-white/[0.06] pb-3.5">
        <LookingAvatar target={lookTarget} size="sm" thinking={working} label="Vesper" color="vesper" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white">Vesper</p>
          <p className="flex items-center gap-1.5 text-[11px] text-neutral-500"><span className="size-1.5 rounded-full" style={{ background: LIME }} /> Motion · çevrimiçi</p>
        </div>
        {!reduce && (
          <button type="button" onClick={() => setRun((n) => n + 1)} className="press ml-auto inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1 text-[11.5px] text-neutral-400 hover:bg-white/[0.06] hover:text-white">
            <RotateCcw className="size-3" /> Tekrar oynat
          </button>
        )}
      </div>

      <div ref={scrollRef} className="h-[400px] space-y-4 overflow-hidden py-4 sm:h-[440px]">
        <div className="flex gap-3">
          <div className="mt-0.5 shrink-0"><AiAvatar size="sm" color="vesper" thinking={working} label="Vesper" className="!size-6" /></div>
          <p className="max-w-[85%] rounded-2xl rounded-tl-md bg-white/[0.05] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-neutral-200">Merhaba! Nasıl bir video istersin? Beğendiğin bir video varsa referans olarak bırakabilirsin.</p>
        </div>

        <AnimatePresence>
          {sent && (
            <motion.div key={`q${run}`} initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={SPRING} className="flex flex-col items-end gap-2">
              <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                <FileVideo className="size-4 shrink-0 text-neutral-400" />
                <span className="text-xs text-neutral-200">{demo.ref}</span>
                <span className="text-[11px] text-neutral-500">53 sn</span>
              </div>
              <p className="max-w-[85%] rounded-2xl rounded-tr-md bg-white px-3.5 py-2.5 text-[13.5px] leading-relaxed text-black">{demo.prompt}</p>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {(working || answering) && (
            <motion.div key={`a${run}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} className="flex gap-3">
              <div className="mt-0.5 shrink-0"><AiAvatar size="sm" color="vesper" thinking={working} label="Vesper" className="!size-6" /></div>
              <div className="min-w-0 max-w-[92%] flex-1 space-y-3 rounded-2xl rounded-tl-md bg-white/[0.05] px-3.5 py-3 text-[13.5px] leading-relaxed text-neutral-300">
                {working && !nodes.length && <TextShimmer className="text-[12px]">Düşünüyor…</TextShimmer>}
                {nodes.length > 0 && <LiveTrace nodes={shown} live={working} summaryText={working ? (nodes.at(-1)?.status === 'running' ? nodes.at(-1)!.label + '…' : 'Çalışıyor…') : '6 adım · plan, referans, palet, kod, kontrol, render'} />}
                {answering && (
                  <>
                    <p>{demo.reply.split(' ').slice(0, replyWords).join(' ')}</p>
                    {phase === 'done' && (
                      <motion.div initial={{ opacity: 0, scale: 0.97, filter: 'blur(6px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} transition={SPRING}>
                        <VideoPlayer className="aspect-video bg-black">
                          <VideoPlayerVideo src={demo.video} poster={demo.poster} autoPlay muted loop />
                          <VideoPlayerControls>
                            <VideoPlayerPlay />
                            <VideoPlayerTime mode="elapsed" />
                            <VideoPlayerSeek />
                            <VideoPlayerVolume />
                            <VideoPlayerFullscreen />
                          </VideoPlayerControls>
                        </VideoPlayer>
                      </motion.div>
                    )}
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <LiquidInput ref={inputRef} textRef={textRef} sendRef={sendRef} value={typed} placeholder="Bana bir video yap…"
        files={attached ? [{ name: demo.ref, size: '53 sn' }] : []} focused={phase === 'click' || phase === 'type' || phase === 'aim' || phase === 'press'}
        dragOver={phase === 'drag'} sendPressed={phase === 'press'} modelLabel="16:9 · 53 sn" dropHint="Referansı buraya bırak" />

      {!reduce && (
        <motion.div ref={cursorRef} className="pointer-events-none absolute z-40" initial={false}
          animate={{ left: cursor.x, top: cursor.y, opacity: cursor.visible ? 1 : 0 }}
          transition={{ type: 'spring', bounce: 0, duration: phase === 'drag' ? 1.05 : 0.7 }}>
          <AnimatePresence>
            {(phase === 'enter' || phase === 'drag') && (
              <motion.div key="chip" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ duration: 0.2 }}
                className="absolute left-3 top-4 flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/15 bg-neutral-900/90 px-2.5 py-1 text-[11px] text-neutral-200 shadow-xl">
                <FileVideo className="size-3 shrink-0" /> {demo.ref}
              </motion.div>
            )}
          </AnimatePresence>
          <Pointer pressed={phase === 'click' || phase === 'press'} />
        </motion.div>
      )}
    </div>
  )
}
