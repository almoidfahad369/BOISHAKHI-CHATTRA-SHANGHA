'use client'
import { useEffect, useState } from 'react'
import { useI18n } from '@/components/i18n-provider'
import { elapsed } from '@/lib/live/project'
import type { LiveSummary } from '@/lib/live/view'
import { clockText } from './text'

/** The current time, ticking once a second while the clock runs. Null until the page is active, so server and browser agree. */
export function useNow(on: boolean) {
  const [now, set] = useState<number | null>(null)
  useEffect(() => { const first = setTimeout(() => set(Date.now())); const id = on ? setInterval(() => set(Date.now()), 1000) : undefined; return () => { clearTimeout(first); clearInterval(id) } }, [on])
  return now
}
export function Clock({ match: m, className }: { match: LiveSummary; className?: string }) {
  const { f } = useI18n(); const now = useNow(!!m.clock.startedAt)
  if (m.engine !== 'football' || m.status === 'scheduled' || m.status === 'completed' || m.phase === 'not_started' || m.phase === 'penalties') return null
  return <span className={className} role="timer">{now === null ? '--:--' : clockText(elapsed(m.clock, now), f)}{m.clock.stoppage > 0 && <span className="ml-1.5 text-[0.7em] text-gold">+{f.num(m.clock.stoppage)}</span>}</span>
}
