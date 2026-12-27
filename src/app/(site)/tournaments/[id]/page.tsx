import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { cache } from 'react'
import { Trophy } from 'lucide-react'
import { LiveRefresh } from '@/components/live-refresh'
import { Rules, SponsorRow } from '@/components/live/competition'
import { LiveList } from '@/components/live/live-home'
import { Bracket } from '@/components/sports/bracket'
import { MatchCard } from '@/components/sports/match-card'
import { PointsTable } from '@/components/sports/points-table'
import { Button } from '@/components/ui/button'
import { Avatar, Badge, Empty, Table, TeamMark } from '@/components/ui/display'
import { TabLinks } from '@/components/ui/tabs'
import { mediaUrl } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { competitionHref, getActive, getCompetition, getSponsors, getSquads, type Competition } from '@/lib/live/data'
import { db } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const load = cache(async (id: string): Promise<Row | null> => {
  if (!UUID.test(id)) return null
  const regular = (await (await db()).from('tournament_list').select('*').eq('id', id).maybeSingle()).data as Row | null
  return regular ?? await getCompetition('bpl', id)
})
export async function generateMetadata({ params }: Props): Promise<Metadata> { const { f } = await getI18n(); const x = await load((await params).id); return x ? { title: f.pick(x) } : {} }

export default async function Tournament({ params, searchParams }: Props) {
  const { t, f } = await getI18n(); const { id } = await params; const x = await load(id)
  if (!x) notFound()
  if (x.type === 'bpl') redirect(competitionHref(x as Competition))
  const client = await db()
  const [m, p, s, st, r] = await Promise.all([
    client.from('match_list').select('*').eq('tournament_id', id).order('match_no'), client.from('points_table').select('*').eq('tournament_id', id),
    client.from('tournament_players').select('*').eq('tournament_id', id).order('sold_price', { ascending: false, nullsFirst: false }), client.from('player_stats').select('*').eq('tournament_id', id),
    client.from('tournament_results').select('*').eq('tournament_id', id).order('event_name').order('position'),
  ])
  const [active, squads, sponsors] = await Promise.all([getActive(), getSquads(x.engine === 'football' || x.engine === 'badminton' ? x.engine : 'other', id), getSponsors('tournaments')]); const roles = new Map(squads.flatMap((y) => y.players.map((z) => [z.id, z] as const)))
  const matches = (m.data ?? []) as Row[]; const teams = (p.data ?? []) as Row[]; const players = (s.data ?? []) as Row[]; const stats = (st.data ?? []) as Row[]; const results = (r.data ?? []) as Row[]
  const league = matches.some((y) => y.stage === 'group'); const knockout = matches.some((y) => y.stage !== 'group')
  const tabs = [
    ...(matches.length ? [{ key: 'matches', label: t('ম্যাচ', 'Matches') }] : []), ...(league || (teams.length && !knockout && ['cricket', 'football'].includes(x.engine)) ? [{ key: 'points', label: t('পয়েন্ট টেবিল', 'Points table') }] : []),
    ...(knockout ? [{ key: 'draw', label: t('নকআউট ড্র', 'Draw') }] : []), ...(teams.length ? [{ key: 'teams', label: x.engine === 'badminton' ? t('প্রতিযোগী', 'Entries') : t('দল ও স্কোয়াড', 'Teams and squads') }] : []),
    ...(['cricket', 'football'].includes(x.engine) && matches.length ? [{ key: 'stats', label: t('পরিসংখ্যান', 'Statistics') }] : []), ...(results.length ? [{ key: 'results', label: t('ফলাফল', 'Results') }] : []), ...(f.pick(x, 'rules') ? [{ key: 'rules', label: t('নিয়মাবলি', 'Rules') }] : []),
  ]
  const asked = (await searchParams).tab; const tab = tabs.some((y) => y.key === asked) ? asked! : tabs[0]?.key
  const top = (key: string, min = 1) => [...stats].filter((y) => Number(y[key]) >= min).sort((a, b) => Number(b[key]) - Number(a[key])).slice(0, 10)
  const board = (title: string, rows: Row[], cols: [string, (y: Row) => string][]) => rows.length > 0 && (
    <section className="overflow-hidden rounded-lg border bg-card"><h3 className="border-b px-5 py-3 text-xl">{title}</h3><Table caption={title} className="tnum" head={[t('খেলোয়াড়', 'Player'), ...cols.map((c) => c[0])]}>{rows.map((y) => <tr key={y.player_id}><td><span className="block min-w-36 font-semibold">{f.pick(y)}</span><span className="text-[0.95rem] text-muted-foreground">{f.pick(y, 'team')}</span></td>{cols.map(([k, v], i) => <td key={k} className={i === 0 ? 'text-xl font-bold text-primary' : ''}>{v(y)}</td>)}</tr>)}</Table></section>)
  return (
    <div className="stadium min-h-[70dvh]">
      {matches.some((y) => y.status === 'live') && <LiveRefresh tables={['matches', 'innings']} filter={`tournament_id=eq.${id}`} />}
      <div className="border-b bg-[linear-gradient(120deg,#0b6e2e,#06351a_60%)]"><div className="shell py-10">
        <Link href="/tournaments" className="font-medium text-white/80 underline-offset-4 hover:underline">{t('সব টুর্নামেন্ট', 'All tournaments')}</Link>
        <h1 className="mt-2 text-4xl sm:text-6xl">{f.pick(x)}</h1>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-white/85"><Badge tone={TONE[x.status]}>{label('tournamentStatus', x.status, t)}</Badge>{f.pick(x, 'sport')}, {label('tournamentFormat', x.format, t)}{x.start_date && <span>{f.date(x.start_date)}{x.end_date && ` – ${f.date(x.end_date)}`}</span>}{x.venue_bn && <span>{f.pick(x, 'venue')}</span>}</p>
        {f.pick(x, 'description') && <p className="mt-3 max-w-[65ch] text-white/90">{f.pick(x, 'description')}</p>}
        <div className="mt-5 flex flex-wrap gap-3">{x.format === 't20_auction' && <Button asChild variant={x.status === 'auction' ? 'gold' : 'onDark'}><Link href={`/auction/${id}`}>{x.status === 'auction' ? t('লাইভ নিলাম দেখুন', 'Watch the live auction') : t('নিলামের ফল', 'Auction results')}</Link></Button>}{x.status === 'registration' && <Button asChild variant="gold"><Link href="/portal/tournaments">{t('খেলোয়াড় নিবন্ধন', 'Register as a player')}</Link></Button>}</div>
        {x.champion_bn && <dl className="mt-7 flex flex-wrap gap-x-10 gap-y-4 border-t border-white/20 pt-5"><div className="flex items-center gap-3"><Trophy className="size-9 text-gold" aria-hidden /><div><dt className="text-white/80">{t('চ্যাম্পিয়ন', 'Champions')}</dt><dd className="font-display text-2xl font-bold text-gold">{f.pick(x, 'champion')}</dd></div></div>{x.runner_bn && <div><dt className="text-white/80">{t('রানার্সআপ', 'Runners-up')}</dt><dd className="font-display text-2xl font-bold">{f.pick(x, 'runner')}</dd></div>}{x.best_bn && <div><dt className="text-white/80">{t('টুর্নামেন্ট সেরা', 'Player of the tournament')}</dt><dd className="font-display text-2xl font-bold">{f.pick(x, 'best')}</dd></div>}</dl>}
      </div></div>
      <div className="shell py-7">
        <LiveList initial={active} only={{ scope: 'tournament', competition: id }} className="mb-8" />
        {tabs.length ? <TabLinks label={f.pick(x)} current={tab!} tabs={tabs.map((y) => ({ ...y, href: `/tournaments/${id}?tab=${y.key}` }))} /> : <Empty title={t('দল ও সূচি শিগগিরই আসছে', 'Teams and fixtures are coming soon')} />}
        {tab === 'matches' && <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{[...matches].sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live')).map((y) => <MatchCard key={y.id} match={y} />)}</div>}
        {tab === 'points' && <PointsTable rows={teams} engine={x.engine} />}
        {tab === 'draw' && <Bracket matches={matches} />}
        {tab === 'teams' && <div className="grid gap-4 md:grid-cols-2">{teams.map((y) => { const squad = players.filter((z) => z.team_id === y.team_id); return (
          <section key={y.team_id} className="rounded-lg border bg-card p-5"><div className="flex items-center gap-3"><TeamMark name={f.pick(y)} short={y.short_name} color={y.color} logo={mediaUrl(y.logo_url)} className="size-12" /><div><h3 className="text-2xl">{f.pick(y)}</h3>{(() => { const boss = squads.find((s) => s.id === y.team_id)?.admin; return boss && !boss.plays && <p className="flex flex-wrap items-center gap-2"><Badge tone="green">{t('টিম অ্যাডমিন', 'Team Admin')}</Badge>{f.pick({ name_bn: boss.bn, name_en: boss.en })}</p> })()}</div></div>
            {squad.length > 0 && <ul className="mt-4 grid gap-x-6 sm:grid-cols-2">{squad.map((z) => <li key={z.id} className="flex items-center gap-3 border-t py-2"><Avatar src={mediaUrl(z.photo_url)} name={f.pick(z)} color={y.color} className="size-9" /><span className="min-w-0 flex-1 leading-tight"><span className="block truncate font-semibold">{f.pick(z)}</span><span className="text-[0.9rem] text-muted-foreground">{label('playerRole', z.role, t)}</span></span>{roles.get(z.id)?.admin && <Badge tone="green">{t('টিম অ্যাডমিন', 'Team Admin')}</Badge>}{roles.get(z.id)?.captain && <Badge tone="gold">{t('অধিনায়ক', 'Captain')}</Badge>}{z.sold_price > 0 && <span className="tnum font-semibold text-gold">{f.money(z.sold_price)}</span>}</li>)}</ul>}
          </section>) })}</div>}
        {tab === 'stats' && x.engine === 'cricket' && <div className="grid gap-5 xl:grid-cols-2">
          {board(t('সর্বোচ্চ রান', 'Most runs'), top('runs'), [[t('রান', 'Runs'), (y) => f.num(y.runs)], [t('ইনিংস', 'Inns'), (y) => f.num(y.innings)], [t('গড়', 'Avg'), (y) => f.num(y.average)], [t('স্ট্রাইক রেট', 'SR'), (y) => f.num(y.strike_rate)], [t('সর্বোচ্চ', 'HS'), (y) => f.num(y.highest)]])}
          {board(t('সর্বোচ্চ উইকেট', 'Most wickets'), top('wickets'), [[t('উইকেট', 'Wkts'), (y) => f.num(y.wickets)], [t('ওভার', 'Overs'), (y) => f.overs(y.balls_bowled)], [t('রান', 'Runs'), (y) => f.num(y.runs_conceded)], [t('ইকোনমি', 'Econ'), (y) => f.num(y.economy)]])}
          {board(t('সর্বোচ্চ ছক্কা', 'Most sixes'), top('sixes'), [[t('ছক্কা', '6s'), (y) => f.num(y.sixes)], [t('চার', '4s'), (y) => f.num(y.fours)]])}
          {board(t('ম্যাচ সেরা', 'Player of the match'), top('mom_awards'), [[t('পুরস্কার', 'Awards'), (y) => f.num(y.mom_awards)], [t('রান', 'Runs'), (y) => f.num(y.runs)], [t('উইকেট', 'Wkts'), (y) => f.num(y.wickets)]])}
        </div>}
        {tab === 'stats' && x.engine === 'football' && <div className="grid gap-5 xl:grid-cols-2">{board(t('সর্বোচ্চ গোল', 'Top scorers'), top('goals'), [[t('গোল', 'Goals'), (y) => f.num(y.goals)]])}{board(t('কার্ড', 'Cards'), [...stats].filter((y) => y.yellows + y.reds > 0), [[t('হলুদ', 'Yellow'), (y) => f.num(y.yellows)], [t('লাল', 'Red'), (y) => f.num(y.reds)]])}</div>}
        {tab === 'rules' && <Rules text={f.pick(x, 'rules')} />}
        {tab === 'results' && <div className="grid gap-5 md:grid-cols-2">{[...Map.groupBy(results, (y) => y.event_name as string)].map(([g, list]) => <section key={g} className="overflow-hidden rounded-lg border bg-card"><h3 className="border-b px-5 py-3 text-xl">{g}</h3><Table caption={g} head={[t('স্থান', 'Place'), t('প্রতিযোগী', 'Participant'), t('ফল', 'Result')]}>{list.map((y) => <tr key={y.id}><td className="tnum text-xl font-bold text-primary">{f.num(y.position)}</td><td className="font-semibold">{y.participant_name}</td><td>{f.digits(y.performance)}</td></tr>)}</Table></section>)}</div>}
        {!!sponsors.length && <div className="mt-12 border-t pt-6"><SponsorRow sponsors={sponsors} title={t('সহযোগিতায়', 'Supported by')} /></div>}
      </div>
    </div>
  )
}
