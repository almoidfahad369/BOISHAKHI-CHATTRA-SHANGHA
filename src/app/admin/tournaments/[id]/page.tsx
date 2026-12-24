import Link from 'next/link'
import { notFound } from 'next/navigation'
import { RecordManager } from '@/components/admin/record-manager'
import { SearchForm } from '@/components/admin/search-form'
import { FixtureGenerator, HonoursForm, MatchManager, PendingPlayers } from '@/components/admin/tournament-tools'
import { Button } from '@/components/ui/button'
import { Badge, PageHead } from '@/components/ui/display'
import { TabLinks } from '@/components/ui/tabs'
import { loadChoices, loadRecords } from '@/lib/admin-data'
import { can, requirePage } from '@/lib/auth'
import { todayInDhaka } from '@/lib/i18n'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { db } from '@/lib/supabase/server'

export default async function Tournament({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; q?: string }> }) {
  const access = await requirePage('tournaments.manage', 'sports.manage')
  const [{ t, f }, client, { id }, q] = await Promise.all([getI18n(), db(), params, searchParams])
  const { data: x } = await client.from('tournament_list').select('*').eq('id', id).maybeSingle()
  if (!x) notFound()
  const tabs = [
    { key: 'teams', label: x.engine === 'badminton' ? t('প্রতিযোগী', 'Entries') : t('দল', 'Teams'), count: f.num(x.team_count) }, { key: 'players', label: t('খেলোয়াড়', 'Players'), count: f.num(x.player_count) },
    { key: 'matches', label: t('সূচি', 'Fixtures'), count: f.num(x.match_count) }, { key: 'results', label: t('ফলাফল তালিকা', 'Result list') }, { key: 'honours', label: t('চ্যাম্পিয়ন', 'Honours') },
  ]
  const tab = tabs.some((y) => y.key === q.tab) ? q.tab! : 'teams'
  const fixed = { tournament_id: id }
  const choices = await loadChoices(tab === 'teams' ? ['users', 'members', 'players'] : tab === 'players' ? ['members', 'teams'] : tab === 'matches' ? ['teams', 'venues'] : ['teams', 'players'], f, t, id)
  const { data: pending } = tab === 'players' ? await client.from('tournament_players').select('*').eq('tournament_id', id).eq('status', 'registered').order('created_at') : { data: [] }
  const { data: matches } = tab === 'matches' ? await client.from('match_list').select('*').eq('tournament_id', id).order('match_no') : { data: [] }
  return (
    <>
      <Link href="/admin/tournaments" className="font-semibold text-brand hover:underline">{t('সব টুর্নামেন্ট', 'All tournaments')}</Link>
      <PageHead title={f.pick(x)} action={<div className="flex flex-wrap gap-2">{x.format === 't20_auction' && can(access, 'auction.manage') && <Button asChild variant="gold"><Link href={`/auction/${id}`}>{t('নিলাম কক্ষ', 'Auction room')}</Link></Button>}{can(access, 'lottery.manage') && x.format !== 't20_auction' && x.format !== 'event' && <Button asChild variant="outline"><Link href={`/admin/tournaments/${id}/lottery`}>{t('দল লটারি', 'Team lottery')}</Link></Button>}<Button asChild variant="outline"><Link href={`/tournaments/${id}`}>{t('ওয়েবসাইটে দেখুন', 'View on website')}</Link></Button></div>}><Badge tone={TONE[x.status]}>{label('tournamentStatus', x.status, t)}</Badge> {f.pick(x, 'sport')}, {label('tournamentFormat', x.format, t)}</PageHead>
      <TabLinks label={f.pick(x)} current={tab} tabs={tabs.map((y) => ({ ...y, href: `/admin/tournaments/${id}?tab=${y.key}` }))} />
      {tab === 'teams' && <RecordManager key="teams" resource="teams" rows={(await loadRecords('teams', { fixed, size: 200 })).rows} choices={choices} fixed={fixed} />}
      {tab === 'players' && <>{!!pending?.length && <PendingPlayers players={pending} />}<SearchForm q={q.q}><input type="hidden" name="tab" value="players" /></SearchForm><RecordManager key="players" resource="players" rows={(await loadRecords('players', { fixed, size: 300, q: q.q })).rows} choices={choices} fixed={fixed} /></>}
      {tab === 'matches' && <>{!matches?.length && <FixtureGenerator id={id} teams={x.team_count} knockout={['knockout', 'singles', 'doubles'].includes(x.format)} start={x.start_date ?? todayInDhaka()} />}<MatchManager tournament={id} matches={matches ?? []} choices={choices} engine={x.engine} /></>}
      {tab === 'results' && <RecordManager key="results" resource="results" rows={(await loadRecords('results', { fixed, size: 300 })).rows} choices={{}} fixed={fixed} />}
      {tab === 'honours' && <HonoursForm id={id} choices={choices} value={{ champion: x.champion_team_id, runner: x.runner_up_team_id, best: x.best_player_id }} />}
    </>
  )
}
