import Link from 'next/link'
import { mediaUrl } from '@/lib/env'
import { Badge, Empty, LiveBadge, Table, TeamMark } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'
import { label } from '@/lib/labels'
import type { Kind, Leader, PublicSponsor, Squad, Standing } from '@/lib/live/data'
import type { LiveSummary } from '@/lib/live/view'
import { cn } from '@/lib/utils'
import { SIDES, isOn, lineText, phaseText, say, teamOf } from './text'

/** The parts every competition page is made of: BPL and the tournaments show the same things from separate data. */
export async function MatchTile({ m, showCompetition, className }: { m: LiveSummary; showCompetition?: boolean; className?: string }) {
  const { t, f } = await getI18n(); const line = lineText(m, f, t)
  const score = (s: 'a' | 'b') => { if (m.status === 'scheduled') return null; if (m.engine === 'cricket') { const i = m.innings.find((x) => x.side === s); return i ? <>{f.num(i.runs)}/{f.num(i.wickets)}<span className="ml-1.5 text-[0.95rem] font-medium text-muted-foreground">({f.overs(i.balls)})</span></> : null } return f.num(m.score[s]) }
  /** A BPL match shows both its inner tournament and its parent season. */
  const tournament = f.pick({ name_bn: m.competition.bn, name_en: m.competition.en })
  const where = m.scope === 'bpl' && m.season ? `${tournament} · ${f.pick({ name_bn: m.season.bn, name_en: m.season.en })}` : tournament
  return (
    <Link href={`/live/${m.slug}`} className={cn('flex h-full flex-col rounded-lg border bg-card p-4 transition-colors hover:border-primary', className)}>
      <span className="mb-3 flex items-center justify-between gap-3 text-[0.95rem] text-muted-foreground"><span className="truncate">{showCompetition ? where : `${label('matchStage', m.stage, t)}, ${t('ম্যাচ', 'match')} ${f.num(m.matchNo)}`}</span>{isOn(m) ? <LiveBadge>{t('লাইভ', 'Live')}</LiveBadge> : <time className="whitespace-nowrap" dateTime={m.at ?? undefined}>{m.at ? f.dateTime(m.at) : t('সময় পরে', 'Time to come')}</time>}</span>
      {SIDES.map((s) => <span key={s} className={cn('flex items-center gap-3 py-1', m.winner && m.winner !== s && 'text-muted-foreground')}><TeamMark name={teamOf(m, s, f, t)} short={m[s]?.short} color={m[s]?.color} logo={mediaUrl(m[s]?.logo)} className="size-9 text-[0.85rem]" /><span className="min-w-0 flex-1 truncate font-display text-lg font-semibold">{teamOf(m, s, f, t)}</span><span className="tnum whitespace-nowrap text-xl font-bold">{score(s)}</span></span>)}
      <span className="mt-auto block pt-3 text-[0.95rem] text-muted-foreground">{line || (m.status === 'scheduled' ? say(m.venue, f) || t('মাঠ পরে জানানো হবে', 'Venue to come') : phaseText(m, f, t))}</span>
    </Link>
  )
}
export async function MatchList({ matches, empty }: { matches: LiveSummary[]; empty: string }) { return matches.length ? <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{matches.map((m) => <li key={m.id}><MatchTile m={m} /></li>)}</ul> : <Empty title={empty} className="rounded-lg border" /> }

export async function Standings({ rows, nrr, goals }: { rows: Standing[]; nrr?: boolean; goals?: boolean }) {
  const { t, f } = await getI18n(); if (!rows.length) return <Empty title={t('পয়েন্ট টেবিল এখনো তৈরি হয়নি', 'No points table yet')} className="rounded-lg border">{t('দল ও সূচি ঠিক হলে এখানে দেখা যাবে।', 'It appears once the teams and fixtures are set.')}</Empty>
  return (
    <div className="grid gap-6">{[...Map.groupBy(rows, (r) => r.group)].map(([group, list]) => (
      <section key={group} className="overflow-hidden rounded-lg border bg-card">{group && <h3 className="border-b px-5 py-3 text-xl">{group}</h3>}
        <Table caption={group || t('পয়েন্ট টেবিল', 'Points table')} className="tnum" head={['#', t('দল', 'Team'), t('ম্যাচ', 'P'), t('জয়', 'W'), t('হার', 'L'), goals ? t('ড্র', 'D') : t('টাই', 'T'), ...(goals ? [t('গোল পার্থক্য', 'GD')] : []), ...(nrr ? [t('নেট রান রেট', 'NRR')] : []), t('পয়েন্ট', 'Pts')]}>{list.map((r) => (
          <tr key={r.team}><td className="text-muted-foreground">{f.num(r.place)}</td><td><span className="flex min-w-44 items-center gap-3 font-sans font-semibold"><TeamMark name={f.pick({ name_bn: r.bn, name_en: r.en })} short={r.short} color={r.color} logo={mediaUrl(r.logo)} className="size-8 text-[0.8rem]" />{f.pick({ name_bn: r.bn, name_en: r.en })}</span></td><td>{f.num(r.played)}</td><td>{f.num(r.won)}</td><td>{f.num(r.lost)}</td><td>{f.num(r.drawn)}</td>{goals && <td>{r.forGoals - r.against > 0 && '+'}{f.num(r.forGoals - r.against)}</td>}{nrr && <td>{(r.nrr ?? 0) > 0 && '+'}{f.num(r.nrr ?? 0, 3)}</td>}<td className="text-xl font-bold text-primary">{f.num(r.points)}</td></tr>))}</Table></section>))}</div>
  )
}

const BOARD: Record<string, [string, string]> = { runs: ['সর্বোচ্চ রান', 'Most runs'], wickets: ['সর্বোচ্চ উইকেট', 'Most wickets'], sixes: ['সর্বোচ্চ ছক্কা', 'Most sixes'], catches: ['সর্বোচ্চ ক্যাচ', 'Most catches'], goals: ['সর্বোচ্চ গোল', 'Top scorers'], assists: ['গোলে সহায়তা', 'Assists'], yellows: ['হলুদ কার্ড', 'Yellow cards'], reds: ['লাল কার্ড', 'Red cards'], points: ['সর্বোচ্চ পয়েন্ট', 'Most points'] }
export async function Leaders({ boards, limit = 10 }: { boards: Record<string, Leader[]>; limit?: number }) {
  const { t, f } = await getI18n(); const list = Object.entries(boards).filter(([, rows]) => rows.length)
  if (!list.length) return <Empty title={t('পরিসংখ্যান এখনো তৈরি হয়নি', 'No statistics yet')} className="rounded-lg border">{t('প্রথম ম্যাচ শেষ হলে সেরা খেলোয়াড়দের তালিকা দেখা যাবে।', 'The leaders appear after the first match.')}</Empty>
  const note = (k: string, x: Leader) => (k === 'runs' && x.note.strike_rate ? `${t('স্ট্রাইক রেট', 'SR')} ${f.num(x.note.strike_rate, 1)}` : k === 'wickets' && x.note.economy !== null ? `${t('ইকোনমি', 'Econ')} ${f.num(x.note.economy, 2)}` : '')
  return <div className="grid gap-5 md:grid-cols-2">{list.map(([k, rows]) => <section key={k} className="rounded-lg border bg-card"><h3 className="border-b px-5 py-3 text-xl">{t(...BOARD[k])}</h3><ol className="divide-y px-5">{rows.slice(0, limit).map((x, n) => <li key={x.id} className="flex items-center gap-4 py-2.5"><span className={cn('tnum w-6 text-lg', n ? 'text-muted-foreground' : 'font-extrabold text-primary')}>{f.num(n + 1)}</span><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{f.pick({ name_bn: x.bn, name_en: x.en })}</span><span className="block truncate text-[0.95rem] text-muted-foreground">{[f.pick({ name_bn: x.teamBn, name_en: x.teamEn }), note(k, x)].filter(Boolean).join(', ')}</span></span><span className={cn('tnum font-extrabold', n ? 'text-xl' : 'text-3xl text-primary')}>{f.num(x.value)}</span></li>)}</ol></section>)}</div>
}

export async function SquadList({ squads }: { squads: Squad[] }) {
  const { t, f } = await getI18n(); if (!squads.length) return <Empty title={t('দল এখনো ঘোষণা হয়নি', 'Teams have not been announced')} className="rounded-lg border" />
  const name = (x: { bn: string; en: string }) => f.pick({ name_bn: x.bn, name_en: x.en })
  return <div className="grid gap-5 md:grid-cols-2">{squads.map((s) => (
    <section key={s.id} id={`team-${s.id}`} className="scroll-mt-24 rounded-lg border bg-card p-5"><div className="flex items-center gap-4"><TeamMark name={name(s)} short={s.short} color={s.color} logo={mediaUrl(s.logo)} className="size-14 text-lg" /><div className="min-w-0"><h3 className="truncate text-2xl">{name(s)}</h3>{s.admin && !s.admin.plays && <p className="mt-0.5 flex flex-wrap items-center gap-2"><Badge tone="green">{t('টিম অ্যাডমিন', 'Team Admin')}</Badge>{name(s.admin)}</p>}</div></div>
      {s.players.length ? <ul className="mt-4 divide-y border-t">{s.players.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5"><span className="tnum w-7 text-lg font-bold text-primary">{p.jersey === null ? '' : f.num(p.jersey)}</span><span className="min-w-0 flex-1 truncate font-semibold">{name(p)}</span>{p.admin && <Badge tone="green">{t('টিম অ্যাডমিন', 'Team Admin')}</Badge>}{p.captain && <Badge tone="gold">{t('অধিনায়ক', 'Captain')}</Badge>}<span className="text-[0.95rem] text-muted-foreground">{label('playerRole', p.role, t)}</span></li>)}</ul> : <p className="mt-4 border-t pt-3 text-muted-foreground">{t('স্কোয়াড এখনো ঠিক হয়নি।', 'The squad has not been decided yet.')}</p>}</section>))}</div>
}

export async function Rules({ text }: { text: string }) { const { t } = await getI18n(); return text.trim() ? <div className="max-w-[70ch] whitespace-pre-line rounded-lg border bg-card p-5 text-lg sm:p-7">{text}</div> : <Empty title={t('নিয়মাবলি এখনো প্রকাশ হয়নি', 'The rules have not been published yet')} className="rounded-lg border" /> }

export function SponsorRow({ sponsors, title, dark }: { sponsors: PublicSponsor[]; title: string; dark?: boolean }) {
  if (!sponsors.length) return null
  return <section aria-label={title}><h2 className={cn('mb-3 text-lg', dark ? 'text-white/80' : 'text-muted-foreground')}>{title}</h2><ul className="flex flex-wrap gap-3">{sponsors.map((s) => { const body = <>{s.logo_url && <img src={mediaUrl(s.logo_url)!} alt="" className="h-9 max-w-24 object-contain" loading="lazy" />}{s.name}</>; const look = 'flex min-h-14 items-center gap-3 rounded-md bg-white px-4 font-semibold text-[#10231a]'; return <li key={s.id}>{s.website && /^https?:\/\//.test(s.website) ? <a href={s.website} target="_blank" rel="noopener sponsored" className={cn(look, 'hover:underline')}>{body}</a> : <span className={look}>{body}</span>}</li> })}</ul></section>
}
export const recent = (list: LiveSummary[]) => list.filter((m) => m.status === 'completed' || m.status === 'abandoned').reverse()
export const coming = (list: LiveSummary[]) => list.filter((m) => m.status === 'scheduled')
export const byKind = (kind: Kind) => ({ nrr: kind === 'bpl' || kind === 'other', goals: kind === 'football' })
