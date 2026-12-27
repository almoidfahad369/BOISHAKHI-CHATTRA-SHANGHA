'use client'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Badge, LiveBadge, Panel } from '@/components/ui/display'
import type { LiveSummary } from '@/lib/live/view'
import { cn } from '@/lib/utils'
import { Board, Mark, useScore } from './board'
import { SIDES, lineText, phaseText, say, teamOf, versusOf } from './text'
import { useActive } from './use-live'

/** The homepage section. With nothing live it renders nothing at all, so the page has no gap. */
export function LiveHome({ initial }: { initial: LiveSummary[] }) {
  const { t, f } = useI18n(); const list = useActive(initial); const [m, ...more] = list; if (!m) return null
  return (
    <section className="stadium" aria-label={t('এখন লাইভ', 'Live now')} id="live-now">
      <Board m={m} heading="h2" />
      <div className="shell flex flex-wrap items-center gap-3 py-5">
        <Button asChild variant="gold"><Link href={`/live/${m.slug}`}>{t('সরাসরি স্কোর দেখুন', 'Follow live')}</Link></Button>
        <Button asChild variant="onDark"><Link href={m.scope === 'bpl' ? (m.seasonId ? `/bpl?season=${m.seasonId}&tournament=${m.competition.id}` : '/bpl') : `/tournaments/${m.competition.id}`}>{m.scope === 'bpl' ? [say(m.competition, f), m.season ? say(m.season, f) : ''].filter(Boolean).join(' · ') : say(m.competition, f)}</Link></Button>
        {more.length > 0 && <Link href="/live" className="ml-auto font-semibold text-gold underline underline-offset-4">{t(`আরও ${f.num(more.length)}টি লাইভ ম্যাচ`, `${more.length} more live match${more.length === 1 ? '' : 'es'}`)}</Link>}
      </div>
    </section>
  )
}

export function LiveLine({ m }: { m: LiveSummary }) {
  const { t, f } = useI18n(); const score = useScore(m)
  return <><div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[0.95rem]"><span className="min-w-0 truncate text-muted-foreground">{m.scope === 'bpl' ? ['BPL', m.season ? say(m.season, f) : '', say(m.competition, f)].filter(Boolean).join(' · ') : say(m.competition, f)}</span><span className="flex items-center gap-2"><LiveBadge>{t('লাইভ', 'Live')}</LiveBadge>{phaseText(m, f, t)}</span></div>
    <div className="grid gap-1.5">{SIDES.map((s) => { const x = score(s); return <p key={s} className="flex items-center gap-3"><Mark m={m} side={s} className="size-9 text-[0.85rem]" /><span className="min-w-0 flex-1 truncate font-display text-lg font-semibold">{teamOf(m, s, f, t)}</span>{x && <span className="tnum whitespace-nowrap text-xl font-bold">{x.main}{x.note && <span className="ml-1.5 text-[0.95rem] font-medium text-muted-foreground">({x.note})</span>}</span>}</p> })}</div>
    {lineText(m, f, t) && <p className="mt-2 font-medium">{lineText(m, f, t)}</p>}</>
}

/** Every match that is live now, BPL first. */
export function LiveList({ initial, empty, only, className }: { initial: LiveSummary[]; empty?: ReactNode; only?: { scope: 'bpl' | 'tournament'; competition?: string; season?: string }; className?: string }) {
  const list = useActive(initial).filter((m) => !only || (m.scope === only.scope && (!only.competition || m.competition.id === only.competition) && (!only.season || m.seasonId === only.season)))
  if (!list.length) return empty ?? null
  return <ul className={cn('grid gap-3 md:grid-cols-2', className)}>{list.map((m) => <li key={m.id}><Link href={`/live/${m.slug}`} className="block h-full rounded-lg border bg-card p-4 hover:border-primary"><LiveLine m={m} /></Link></li>)}</ul>
}

/** Dashboard widget for the BPL staff: what is live, and the shortest way to act on it. */
export function BplLiveStatus({ initial, next }: { initial: LiveSummary[]; next: LiveSummary | null }) {
  const { t, f } = useI18n(); const list = useActive(initial).filter((m) => m.scope === 'bpl')
  return (
    <Panel title={t('BPL লাইভ অবস্থা', 'BPL live status')} action={<Badge tone={list.length ? 'solid' : 'neutral'}>{list.length ? t(`${f.num(list.length)}টি লাইভ`, `${list.length} live`) : t('লাইভ নেই', 'Nothing live')}</Badge>}>
      {list.length ? <ul className="divide-y">{list.map((m) => <li key={m.id} className="py-4 first:pt-0 last:pb-0"><LiveLine m={m} /><div className="mt-3 flex flex-wrap gap-2"><Button asChild size="sm"><Link href={`/admin/bpl/scoring/${m.id}`}>{t('স্কোরিং কনসোল', 'Scoring console')}</Link></Button><Button asChild size="sm" variant="outline"><Link href={`/live/${m.slug}`}>{t('দর্শকের পাতা', 'Public page')}</Link></Button><Button asChild size="sm" variant="outline"><Link href={`/live/${m.slug}/display`} target="_blank">{t('বড় পর্দা', 'Big screen')}</Link></Button></div></li>)}</ul>
        : next ? <><p className="text-muted-foreground">{t('পরের ম্যাচ', 'Next match')}</p><p className="font-display text-lg font-semibold">{versusOf(next, f, t)}</p><p className="text-muted-foreground">{phaseText(next, f, t)}</p><Button asChild size="sm" className="mt-3"><Link href={`/admin/bpl/scoring/${next.id}`}>{t('ম্যাচ শুরু করুন', 'Start the match')}</Link></Button></>
          : <p className="text-muted-foreground">{t('কোনো ম্যাচ নির্ধারিত নেই। সূচি তৈরি করলে এখানে দেখা যাবে।', 'No match is scheduled. It appears here once fixtures exist.')}</p>}
    </Panel>
  )
}

/** Member portal: only while a team of this member is playing. */
export function MyLive({ initial, teams }: { initial: LiveSummary[]; teams: string[] }) {
  const { t } = useI18n(); const mine = useActive(initial).filter((m) => (m.a && teams.includes(m.a.id)) || (m.b && teams.includes(m.b.id))); if (!mine.length) return null
  return <section className="stadium mb-5 rounded-lg p-4 sm:p-6"><h2 className="mb-3 text-2xl">{t('আপনার দল এখন মাঠে', 'Your team is playing now')}</h2><ul className="grid gap-3 md:grid-cols-2">{mine.map((m) => <li key={m.id}><Link href={`/live/${m.slug}`} className="block rounded-lg border bg-card p-4 hover:border-primary"><LiveLine m={m} /></Link></li>)}</ul></section>
}
