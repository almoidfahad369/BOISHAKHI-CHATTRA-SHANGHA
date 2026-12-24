'use client'
import { motion } from 'framer-motion'
import { CircleDot } from 'lucide-react'
import { useI18n } from '@/components/i18n-provider'
import { BallMark } from '@/components/bpl/scorecards'
import { LiveBadge, TeamMark } from '@/components/ui/display'
import { mediaUrl } from '@/lib/env'
import { label } from '@/lib/labels'
import { pointAway } from '@/lib/live/project'
import type { LiveBall, LiveSummary, LiveView, Side } from '@/lib/live/view'
import { cn } from '@/lib/utils'
import { Clock } from './clock'
import { SIDES, isOn, lineText, phaseText, playerOf, say, teamOf, versusOf } from './text'

export const Mark = ({ m, side, className }: { m: LiveSummary; side: Side; className?: string }) => { const { t, f } = useI18n(); return <TeamMark name={teamOf(m, side, f, t)} short={m[side]?.short} color={m[side]?.color} logo={mediaUrl(m[side]?.logo)} className={className} /> }
export const Ball = ({ b }: { b: LiveBall }) => <BallMark ball={{ wicket_type: b.wicket, extra_type: b.extra, extra_runs: b.extras, runs: b.runs }} />
/** Numbers move a little when they change, so a viewer notices the new score. */
export const Pop = ({ children, className }: { children: string; className?: string }) => <motion.span key={children} initial={{ opacity: 0.3, y: '0.18em' }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className={cn('inline-block', className)}>{children}</motion.span>

/** One side's score: runs, goals or the points of the current game, with a smaller note. */
export function useScore(m: LiveSummary) {
  const { f } = useI18n()
  return (s: Side): { main: string; note: string } | null => {
    if (m.engine === 'cricket') { const i = m.innings.find((x) => x.side === s); return i ? { main: `${f.num(i.runs)}/${f.num(i.wickets)}`, note: f.overs(i.balls) } : null }
    if (m.status === 'scheduled') return null
    const shots = m.state.shootout as { a: number; b: number } | undefined
    if (m.engine === 'badminton' && isOn(m) && m.phase !== 'over') return { main: f.num(m.state[s] ?? 0), note: f.num(m.score[s]) }
    return { main: f.num(m.score[s]), note: shots ? f.num(shots[s]) : '' }
  }
}
/** The side that is batting now, or that serves. */
export const sideOn = (m: LiveSummary): Side | null => (!isOn(m) ? null : m.engine === 'cricket' ? (m.status === 'innings_break' ? null : m.innings.at(-1)?.side ?? null) : m.engine === 'badminton' ? SIDES.find((s) => m[s]?.id && m[s]?.id === m.state.server) ?? null : null)

export function Stage({ m }: { m: LiveSummary }) {
  const { t, f } = useI18n()
  return <>{[m.scope === 'bpl' && 'BPL', say(m.competition, f), `${label('matchStage', m.stage, t)}, ${t('ম্যাচ', 'match')} ${f.num(m.matchNo)}`, say(m.venue, f)].filter(Boolean).join(' · ')}</>
}

/** The big scoreboard at the top of the live page. */
export function Board({ m, heading: H = 'h1' }: { m: LiveSummary; heading?: 'h1' | 'h2' }) {
  const { t, f } = useI18n(); const score = useScore(m); const on = sideOn(m); const line = lineText(m, f, t); const duel = m.engine === 'football' || m.engine === 'generic'; const flag = pointAway(m)
  const team = (s: Side) => { const x = score(s); const lost = m.winner && m.winner !== s; const strong = on === s || (!on && !lost); return (
    <div key={s} className={cn('flex items-center gap-3 sm:gap-5', lost && 'opacity-60')}>
      <Mark m={m} side={s} className="size-12 text-base ring-2 ring-white/20 sm:size-16 sm:text-xl" />
      <p className="flex min-w-0 flex-1 items-center gap-2 font-display text-[clamp(1.25rem,4vw,2.2rem)] font-bold leading-tight"><span className="line-clamp-2 py-[0.15em]">{teamOf(m, s, f, t)}</span>{m.engine === 'badminton' && on === s && <CircleDot className="size-5 shrink-0 text-gold" aria-label={t('সার্ভ করছে', 'Serving')} />}</p>
      {x && <p className={cn('tnum flex shrink-0 items-baseline gap-2 whitespace-nowrap font-extrabold leading-none sm:gap-3', strong ? 'text-[clamp(2.6rem,10vw,5.2rem)] text-white' : 'text-[clamp(1.7rem,6vw,3rem)] text-white/75')}><Pop>{x.main}</Pop>{x.note && <span className="text-[0.38em] font-semibold text-gold">{m.engine === 'cricket' ? x.note : `(${x.note})`}</span>}</p>}
    </div>) }
  return (
    <section className="overflow-hidden bg-[linear-gradient(115deg,#0b6e2e,#06351a_55%,#04170d)] text-white" aria-label={versusOf(m, f, t)}>
      {m.scope === 'bpl' && <div className="bpl-stripe" aria-hidden />}
      <div className="shell py-6 sm:py-9">
        <H className="sr-only">{versusOf(m, f, t)}</H>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{isOn(m) && <LiveBadge>{t('লাইভ', 'Live')}</LiveBadge>}<p className="font-semibold text-gold">{phaseText(m, f, t)}</p><Clock match={m} className="tnum ml-auto text-3xl font-extrabold sm:text-4xl" /></div>
        <p className="mt-1 text-white/80"><Stage m={m} /></p>
        {duel ? <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center sm:gap-8">
          {SIDES.map((s) => <div key={s} className={cn('grid min-w-0 justify-items-center gap-3', s === 'a' ? 'order-1' : 'order-3', m.winner && m.winner !== s && 'opacity-60')}><Mark m={m} side={s} className="size-16 text-xl ring-2 ring-white/20 sm:size-24 sm:text-3xl" /><p className="line-clamp-2 py-[0.15em] font-display text-[clamp(1.1rem,3.4vw,2rem)] font-bold leading-tight">{teamOf(m, s, f, t)}</p></div>)}
          <p className="tnum order-2 whitespace-nowrap text-[clamp(3rem,13vw,7rem)] font-extrabold leading-none">{score('a') ? <><Pop>{score('a')!.main}</Pop><span className="mx-2 text-white/40">–</span><Pop>{score('b')!.main}</Pop></> : <span className="text-[0.5em] text-white/70">{t('বনাম', 'v')}</span>}{score('a')?.note && <span className="mt-2 block text-[0.26em] text-gold">{t('টাইব্রেকার', 'Shoot-out')} {score('a')!.note}–{score('b')!.note}</span>}</p>
        </div> : <div className="mt-5 grid gap-4 sm:gap-5">{SIDES.map(team)}</div>}
        {(line || flag) && <p className="mt-5 font-display text-xl font-semibold text-gold sm:text-2xl" aria-live="polite">{flag ? (flag.match ? t(`ম্যাচ পয়েন্ট: ${teamOf(m, flag.side, f, t)}`, `Match point: ${teamOf(m, flag.side, f, t)}`) : t(`গেম পয়েন্ট: ${teamOf(m, flag.side, f, t)}`, `Game point: ${teamOf(m, flag.side, f, t)}`)) : line}</p>}
        {m.mom && <p className="mt-1 text-white/85">{t('ম্যাচ সেরা', 'Player of the match')}: <strong>{say(m.mom, f)}</strong></p>}
        {(m.engine === 'badminton' || m.engine === 'generic') && m.sets.length > 0 && <Sets m={m} />}
      </div>
    </section>
  )
}

export function Sets({ m }: { m: LiveSummary }) {
  const { t, f } = useI18n()
  return (
    <div className="scroll-x mt-5"><table className="tnum min-w-64 text-lg"><caption className="sr-only">{t('পর্বের ফল', 'Score by period')}</caption>
      <thead><tr className="text-left text-[0.95rem] text-white/75"><th className="pr-6 font-medium"><span className="sr-only">{t('দল', 'Team')}</span></th>{m.sets.map((_, n) => <th key={n} className="px-4 text-center font-medium">{m.engine === 'badminton' ? t('গেম', 'Game') : t('পর্ব', 'Period')} {f.num(n + 1)}</th>)}</tr></thead>
      <tbody>{SIDES.map((s) => <tr key={s}><th scope="row" className="max-w-40 truncate py-1 pr-6 text-left font-sans text-base font-semibold">{m[s]?.short || teamOf(m, s, f, t)}</th>{m.sets.map((x, n) => <td key={n} className={cn('px-4 py-1 text-center text-2xl', x[s] > x[s === 'a' ? 'b' : 'a'] ? 'font-extrabold text-gold' : 'text-white/75')}>{f.num(x[s])}</td>)}</tr>)}</tbody></table></div>
  )
}

/** Who is batting, who is bowling, and the last five balls. */
export function CricketNow({ m }: { m: LiveView }) {
  const { t, f } = useI18n(); const c = m.cards.at(-1); if (!c || c.closed) return null
  const who = (id: string | null) => playerOf(m.players, id, f) || '—'; const bat = (id: string | null) => c.batting.find((x) => x.player_id === id); const bowl = c.bowling.find((x) => x.player_id === c.bowler)
  const facts: [string, string][] = [[t('রান রেট', 'Run rate'), f.num(c.crr, 2)], ...(c.rrr !== null ? [[t('দরকারি রেট', 'Required rate'), f.num(c.rrr, 2)] as [string, string]] : []), ...(c.target ? [[c.revised ? t('সংশোধিত লক্ষ্য', 'Revised target') : t('লক্ষ্য', 'Target'), f.num(c.target)] as [string, string]] : []), [t('জুটি', 'Partnership'), `${f.num(c.partnership.runs)} (${f.num(c.partnership.balls)})`]]
  return (
    <section className="grid gap-5 rounded-lg border bg-card p-4 sm:p-6 lg:grid-cols-[1.3fr_1fr]" aria-label={t('এখন মাঠে', 'In the middle')}>
      <div className="grid content-start gap-1">
        {[c.striker, c.nonStriker].map((id, n) => { const x = bat(id); return <p key={n} className="flex items-baseline justify-between gap-3 border-b py-2 text-lg"><span className={cn('min-w-0 truncate', n === 0 && 'font-bold')}>{who(id)}{n === 0 && <span className="ml-1 text-primary" aria-label={t('স্ট্রাইকে', 'On strike')}>*</span>}</span><span className="tnum whitespace-nowrap"><strong className="text-2xl">{f.num(x?.runs ?? 0)}</strong> <span className="text-muted-foreground">({f.num(x?.balls ?? 0)})</span></span></p> })}
        <p className="flex items-baseline justify-between gap-3 py-2 text-lg"><span className="min-w-0 truncate"><span className="text-muted-foreground">{t('বোলার', 'Bowling')}</span> {who(c.bowler)}</span><span className="tnum whitespace-nowrap"><strong className="text-2xl">{f.num(bowl?.wickets ?? 0)}/{f.num(bowl?.runs ?? 0)}</strong> <span className="text-muted-foreground">({f.overs(bowl?.balls ?? 0)})</span></span></p>
      </div>
      <div className="grid content-start gap-4">
        <div><p className="mb-2 text-muted-foreground">{t('শেষ ৫ বল', 'Last 5 balls')}</p><div className="flex gap-2">{m.balls.filter((b) => b.innings === c.number).slice(-5).map((b) => <Ball key={b.id} b={b} />)}</div></div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">{facts.map(([k, v]) => <div key={k}><dt className="text-[0.95rem] text-muted-foreground">{k}</dt><dd className="tnum text-2xl font-bold">{v}</dd></div>)}</dl>
      </div>
    </section>
  )
}
