import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { LiveRefresh } from '@/components/live-refresh'
import { CricketScoreboard } from '@/components/sports/cricket-scoreboard'
import { Empty, LiveBadge, Table, TeamMark } from '@/components/ui/display'
import { mediaUrl } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'
import { label } from '@/lib/labels'
import { resultText, sideScore, teamName } from '@/lib/match'
import { loadMatch } from '@/lib/scoring'
import { cn, type Row } from '@/lib/utils'

type Props = { params: Promise<{ id: string }> }
const load = cache(loadMatch)
export async function generateMetadata({ params }: Props): Promise<Metadata> { const { t, f } = await getI18n(); const d = await load((await params).id); return d ? { title: `${teamName(d.match, 'a', f, t)} ${t('বনাম', 'v')} ${teamName(d.match, 'b', f, t)}` } : {} }

export default async function Match({ params }: Props) {
  const { t, f } = await getI18n(); const { id } = await params; const data = await load(id)
  if (!data) notFound()
  const { match: m, events, players } = data; const who = new Map(players.map((p) => [p.id, f.pick(p)]))
  return (
    <div className="stadium min-h-[70dvh]">
      {m.status !== 'completed' && m.status !== 'abandoned' && <LiveRefresh tables={['innings', 'deliveries', 'match_events']} filter={`match_id=eq.${id}`} poll={15} />}
      {m.status === 'live' && <LiveRefresh tables={['matches']} filter={`id=eq.${id}`} poll={60} />}
      <div className="border-b bg-[linear-gradient(120deg,#0b6e2e,#06351a_60%)]"><div className="shell py-8">
        <div className="flex flex-wrap items-center justify-between gap-3"><p><Link href={`/tournaments/${m.tournament_id}`} className="font-semibold underline-offset-4 hover:underline">{f.pick(m, 'tournament')}</Link><span className="text-white/80">, {label('matchStage', m.stage, t)}</span></p>{m.status === 'live' ? <LiveBadge>{t('লাইভ', 'Live')}</LiveBadge> : <span className="text-white/85">{label('matchStatus', m.status, t)}</span>}</div>
        <h1 className="sr-only">{teamName(m, 'a', f, t)} {t('বনাম', 'v')} {teamName(m, 'b', f, t)}</h1>
        <div className="mt-6 grid gap-5 md:grid-cols-2 md:gap-10">{(['a', 'b'] as const).map((s) => { const score = sideScore(m, s, f); const lost = m.winner_team_id && m.winner_team_id !== m[`team_${s}_id`]; return (
          <div key={s} className={cn('flex items-center gap-4', lost && 'opacity-65')}><TeamMark name={teamName(m, s, f, t)} short={m[`${s}_short`]} color={m[`${s}_color`]} logo={mediaUrl(m[`${s}_logo`])} className="size-14 text-lg ring-2 ring-white/20" /><p className="min-w-0 flex-1 font-display text-2xl font-bold leading-tight">{teamName(m, s, f, t)}</p>{score && <p className="tnum whitespace-nowrap text-4xl font-extrabold sm:text-5xl">{score.main}{score.note && <span className="ml-2 text-lg font-medium text-white/75">({score.note})</span>}</p>}</div>) })}</div>
        <p className="mt-6 font-display text-xl font-semibold text-gold" aria-live="polite">{resultText(m, f, t) || (m.scheduled_at ? f.dateTime(m.scheduled_at) : t('সময় পরে জানানো হবে', 'Time to be announced'))}</p>
        <p className="mt-1 text-white/80">{[f.pick(m, 'venue'), m.scheduled_at && m.status !== 'scheduled' && f.dateTime(m.scheduled_at), m.mom_bn && `${t('ম্যাচ সেরা', 'Player of the match')} ${f.pick(m, 'mom')}`, m.officials && `${t('অফিসিয়াল', 'Officials')} ${m.officials}`].filter(Boolean).join(', ')}</p>
      </div></div>
      <div className="shell py-8">
        {m.status === 'scheduled' ? <Empty title={t('খেলা এখনো শুরু হয়নি', 'The match has not started')}>{t('শুরু হলে এই পাতায় সরাসরি স্কোর দেখা যাবে, রিফ্রেশ করতে হবে না।', 'Live scores will appear here when play begins. No refresh needed.')}</Empty>
          : m.engine === 'cricket' ? (data.innings.length ? <CricketScoreboard data={data} /> : <Empty title={t('টস হয়েছে, ইনিংস শুরু হচ্ছে', 'Toss done, the innings is about to begin')} />)
          : (m.sets as Row[])?.length ? <div className="overflow-hidden rounded-lg border bg-card"><Table caption={t('সেট', 'Sets')} className="tnum" head={[t('প্রতিযোগী', 'Entry'), ...(m.sets as Row[]).map((_, i) => `${t('সেট', 'Set')} ${f.num(i + 1)}`)]}>{(['a', 'b'] as const).map((s) => <tr key={s}><td className="font-semibold">{teamName(m, s, f, t)}</td>{(m.sets as Row[]).map((x, i) => <td key={i} className={cn('text-2xl', x[s] > x[s === 'a' ? 'b' : 'a'] ? 'font-extrabold text-primary' : 'text-muted-foreground')}>{f.num(x[s])}</td>)}</tr>)}</Table></div>
          : events.length ? <ol className="divide-y rounded-lg border bg-card">{events.map((e) => <li key={e.id} className="flex items-center gap-4 px-5 py-3"><span className="tnum w-12 text-2xl font-bold text-primary">{f.num(e.minute)}′</span><span className={cn('h-6 w-4 shrink-0 rounded-[2px]', e.kind === 'yellow' ? 'bg-[#ffd166]' : e.kind === 'red' ? 'bg-[#d90429]' : 'rounded-full bg-white')} aria-hidden /><span><strong>{label('footballEvent', e.kind, t)}</strong> {e.player_id && who.get(e.player_id)}<span className="block text-[0.95rem] text-muted-foreground">{f.pick(m, e.team_id === m.team_a_id ? 'a' : 'b')}</span></span></li>)}</ol>
          : <Empty title={m.status === 'live' ? t('খেলা চলছে', 'Match in progress') : t('ম্যাচের বিস্তারিত রেকর্ড নেই', 'No detailed record for this match')} />}
      </div>
    </div>
  )
}
