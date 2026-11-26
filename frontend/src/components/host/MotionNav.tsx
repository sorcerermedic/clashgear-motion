// A plain top bar with the props the Motion page passes; swap in your own site header.
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

export function MotionNav({ links, cta, product = 'Motion', home = '/', productClass = 'font-semibold' }: {
  links: { href: string; label: string }[]; cta: React.ReactNode; product?: string; home?: string; productClass?: string
}) {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.06] bg-black/60 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5">
        <Link to={home} className={cn('text-sm', productClass)}>{product}</Link>
        <nav className="hidden items-center gap-5 text-[13px] text-neutral-300 sm:flex">
          {links.map((l) => <a key={l.href} href={l.href} className="hover:text-white">{l.label}</a>)}
        </nav>
        {cta}
      </div>
    </header>
  )
}
