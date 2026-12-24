import type { ComponentProps, ReactNode } from 'react'
import type { Tone } from '@/lib/labels'
import { cn } from '@/lib/utils'

const TONES: Record<Tone, string> = {
  green: 'bg-[#0b6e2e]/12 text-[#0a5a26] [.stadium_&]:bg-[#4fd07d]/15 [.stadium_&]:text-[#8be8ab] [.contrast_&]:bg-[#7dffa8] [.contrast_&]:text-black',
  red: 'bg-[#d90429]/10 text-[#b00321] [.stadium_&]:bg-[#ff5a6e]/15 [.stadium_&]:text-[#ff9aa6] [.contrast_&]:bg-[#ff9aa6] [.contrast_&]:text-black',
  gold: 'bg-[#ffd166]/35 text-[#6b4a00] [.stadium_&]:bg-[#ffd166]/15 [.stadium_&]:text-[#ffd166] [.contrast_&]:bg-[#ffd166] [.contrast_&]:text-black',
  neutral: 'bg-muted text-muted-foreground',
  solid: 'bg-[#d90429] text-white',
}
export const Badge = ({ tone = 'neutral', className, ...props }: ComponentProps<'span'> & { tone?: Tone }) => (
  <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm px-2 py-0.5 text-[0.9rem] font-semibold leading-6', TONES[tone], className)} {...props} />
)
export const LiveBadge = ({ children }: { children: ReactNode }) => <Badge tone="solid"><span className="live-dot size-2 rounded-full bg-white" aria-hidden />{children}</Badge>

export const Panel = ({ title, action, children, className, flush }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) => (
  <section className={cn('min-w-0 rounded-lg border bg-card', className)}>
    {title && <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5"><h2 className="text-xl">{title}</h2>{action}</header>}
    <div className={flush ? '' : 'p-4 sm:p-5'}>{children}</div>
  </section>
)

export const Empty = ({ title, children, action, className }: { title: string; children?: ReactNode; action?: ReactNode; className?: string }) => (
  <div className={cn('grid justify-items-center gap-2 px-4 py-12 text-center', className)}>
    <img src="/images/logo.png" alt="" width={56} height={56} className="mb-1 opacity-60 grayscale" />
    <p className="font-display text-xl font-semibold">{title}</p>
    {children && <p className="max-w-prose text-muted-foreground">{children}</p>}
    {action && <div className="mt-3">{action}</div>}
  </div>
)

export const Skeleton = ({ className }: { className?: string }) => <div className={cn('animate-pulse rounded-md bg-muted', className)} aria-hidden />

export function Table({ head, children, caption, className }: { head: ReactNode[]; children: ReactNode; caption?: string; className?: string }) {
  return (
    <div className="scroll-x" tabIndex={0} role="region" aria-label={caption}>
      <table className={cn('w-full border-collapse text-left [&_td]:border-t [&_td]:px-3 [&_td]:py-2.5 [&_td:first-child]:pl-4 [&_td:last-child]:pr-4 [&_th:first-child]:pl-4 [&_th:last-child]:pr-4 sm:[&_td:first-child]:pl-5 sm:[&_th:first-child]:pl-5', className)}>
        <thead><tr>{head.map((h, i) => <th key={i} scope="col" className="whitespace-nowrap px-3 py-2.5 text-[0.95rem] font-medium text-muted-foreground">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export function Avatar({ src, name, className, color }: { src?: string | null; name: string; className?: string; color?: string }) {
  const box = cn('grid size-10 shrink-0 place-items-center overflow-hidden rounded-md object-cover font-display font-bold text-white', className)
  if (src) return <img src={src} alt="" className={box} loading="lazy" />
  return <span className={box} style={{ background: color ?? '#2f6b47' }} aria-hidden>{[...new Intl.Segmenter('bn', { granularity: 'grapheme' }).segment(name.trim())][0]?.segment ?? ''}</span>
}

export const TeamMark = ({ name, short, color, logo, className }: { name: string; short?: string | null; color?: string | null; logo?: string | null; className?: string }) =>
  logo ? <img src={logo} alt="" className={cn('size-10 shrink-0 rounded-md object-cover', className)} loading="lazy" />
    : <span className={cn('grid size-10 shrink-0 place-items-center rounded-md font-display text-[0.95rem] font-extrabold text-white', className)} style={{ background: color ?? '#2f6b47' }} aria-hidden>{short || name.slice(0, 2)}</span>

export const PageHead = ({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0"><h1 className="text-3xl sm:text-4xl">{title}</h1>{children && <div className="mt-1.5 max-w-[65ch] text-muted-foreground">{children}</div>}</div>
    {action}
  </div>
)

export const Stat = ({ label, value, note, className }: { label: string; value: ReactNode; note?: ReactNode; className?: string }) => (
  <div className={cn('min-w-0', className)}><dt className="text-muted-foreground">{label}</dt><dd className="tnum text-3xl font-bold leading-tight sm:text-4xl">{value}</dd>{note && <dd className="text-[0.95rem] text-muted-foreground">{note}</dd>}</div>
)
