import Link from 'next/link'
import { MatchLine } from '@/components/bpl/match-line'
import { AwardsForm, LockButton, ResultForm } from '@/components/bpl/match-tools'
import { NoSeason } from '@/components/bpl/no-season'
import { Button } from '@/components/ui/button'
import { Empty, PageHead, Panel } from '@/components/ui/display'
import { getAwards, getLeaders, getMatches, getPlayers, getTeams, openBpl } from '@/lib/bpl/data'
import { isDone, nameOf } from '@/lib/bpl/text'
import { OPTIONS, type Option } from '@/lib/labels'
import type { Row } from '@/lib/utils'

export default async function Results() {
  const { t, f, season, editable } = await openBpl('/admin/bpl/results')
  if (!season) return <NoSeason />
  const [matches, awards, players, teams, runs, wickets] = await Promise.all([getMatches(season.id, { newest: true }), getAwards(season.id), getPlayers(season.id), getTeams(season.id, true), getLeaders(season.id, 'runs', { limit: 100 }), getLeaders(season.id, 'wickets', { limit: 100 })])
  const done = matches.filter(isDone); const waiting = matches.filter((m) => !isDone(m) && m.team_a_id && m.team_b_id && !m.is_locked).reverse(); const final = done.find((m) => m.stage === 'final' && m.winner_team_id)
  // An all-rounder is judged on both skills: a wicket counts as much as 20 runs.
  const worth = (p: Row) => p.runs + p.wickets * 20; const both = wickets.filter((p) => p.runs > 0).sort((a, b) => worth(b) - worth(a))[0]
  const suggest = { champion: final?.winner_team_id, runner_up: final && (final.winner_team_id === final.team_a_id ? final.team_b_id : final.team_a_id), best_batsman: runs[0]?.player_id, best_bowler: wickets[0]?.player_id, best_all_rounder: both?.player_id }
  const squad = (m: Row) => players.filter((p) => p.team_id && (p.team_id === m.team_a_id || p.team_id === m.team_b_id))
  const winner = (a?: Row) => (!a ? '—' : a.team_id ? nameOf(teams.find((x) => x.id === a.team_id), f) : f.pick(players.find((p) => p.id === a.player_id)))
  return (
    <>
      <PageHead title={t('ফলাফল', 'Results')} action={<Button asChild variant="outline"><a href={`/api/admin/bpl/export/season-report?season=${season.id}`}>{t('সিজন রিপোর্ট PDF', 'Season report PDF')}</a></Button>}>{t('বল-বাই-বল স্কোর হলে ফল নিজে থেকে আসে। ওয়াকওভার, সুপার ওভার বা বৃষ্টির ফল এখানে দিন।', 'Results come by themselves from ball-by-ball scoring. Enter walkovers, super overs and washed-out matches here.')}</PageHead>
      <Panel title={t('সিজনের সেরা', 'Season awards')} action={editable && <AwardsForm season={season.id} awards={awards} suggest={suggest} teams={teams.map((x) => ({ value: x.id, label: nameOf(x, f) }))} players={players.map((p) => ({ value: p.id, label: f.pick(p) }))} />} className="mb-5"><dl className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-5">{(OPTIONS.bplAward as Option[]).map(([k, bn, en]) => <div key={k}><dt className="text-muted-foreground">{t(bn, en)}</dt><dd className="font-display text-xl font-bold">{winner(awards.find((x) => x.award === k))}</dd></div>)}</dl></Panel>
      <Panel flush title={t('সমাপ্ত ম্যাচ', 'Completed matches')} className="mb-5">{done.length ? <ul className="divide-y">{done.map((m) => <MatchLine key={m.id} match={m} t={t} f={f} note={m.result_json?.note && <p className="text-[0.95rem]">{m.result_json.note}</p>}>{editable && !m.is_locked && <ResultForm match={m} players={squad(m)} />}<Button asChild size="sm" variant="outline"><Link href={`/admin/bpl/scoring/${m.id}`}>{t('স্কোরকার্ড', 'Scorecard')}</Link></Button><Button asChild size="sm" variant="outline"><a href={`/api/admin/bpl/export/scorecard?match=${m.id}`}>PDF</a></Button>{editable && <LockButton match={m} />}</MatchLine>)}</ul> : <Empty title={t('এখনো কোনো ম্যাচ শেষ হয়নি', 'No completed matches yet')} />}</Panel>
      {editable && !!waiting.length && <Panel flush title={t('ফল বাকি', 'Waiting for a result')}><ul className="divide-y">{waiting.slice(0, 30).map((m) => <MatchLine key={m.id} match={m} t={t} f={f}><ResultForm match={m} players={squad(m)} /></MatchLine>)}</ul></Panel>}
    </>
  )
}
