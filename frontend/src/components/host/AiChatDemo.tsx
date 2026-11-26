// Pointer and LookingAvatar, the two pieces the Motion demo reuses.
import { useEffect, useRef, useState, type RefObject } from 'react'
import { motion, useInView } from 'framer-motion'
import { AiAvatar, type AvatarColor, type AvatarSize } from '@/components/ui/ai-avatar'

type Pt = { x: number; y: number }

// macOS arrow: black body inside a white rim; the tip is the hotspot.
export function Pointer({ pressed }: { pressed: boolean }) {
  return (
    <motion.svg width="24" height="26" viewBox="0 0 24 26" style={{ originX: 0.2, originY: 0.1 }} animate={{ scale: pressed ? 0.88 : 1 }} transition={{ type: 'spring', bounce: 0, duration: 0.18 }}
      className="-ml-[5px] -mt-[3px] drop-shadow-[0_1.5px_2.5px_rgba(0,0,0,0.45)]">
      <path d="M5 3v19.6l4.7-4.4 3.1 7.1 3.6-1.6-3-6.9h6.6z" fill="#fff" />
      <path d="M6.6 6.8v12.1l3.6-3.4 3.4 7.7 1-.45-3.35-7.6h5.05z" fill="#000" />
    </motion.svg>
  )
}

/** An avatar whose eyes follow `target` (client coordinates), re-aimed on animation frames. */
export function LookingAvatar({ target, size, thinking, label, color }: { target: RefObject<(() => Pt | null) | null>; size: AvatarSize; thinking?: boolean; label: string; color?: AvatarColor }) {
  const ref = useRef<HTMLDivElement>(null)
  const [look, setLook] = useState<Pt>({ x: 0, y: 0 })
  const inView = useInView(ref)
  useEffect(() => {
    if (!inView) return
    let raf = 0
    let last = { x: 0, y: 0 }
    const tick = () => {
      const el = ref.current, t = target.current?.()
      if (el && t) {
        const r = el.getBoundingClientRect()
        const dx = t.x - (r.left + r.width / 2), dy = t.y - (r.top + r.height / 2)
        const d = Math.hypot(dx, dy) || 1
        const k = Math.min(1, d / 220) // close targets give a smaller glance
        const next = { x: (dx / d) * k, y: (dy / d) * k }
        if (Math.abs(next.x - last.x) > 0.04 || Math.abs(next.y - last.y) > 0.04) { last = next; setLook(next) }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [inView, target])
  return <div ref={ref} className="shrink-0"><AiAvatar size={size} look={look} thinking={thinking} label={label} color={color} /></div>
}
