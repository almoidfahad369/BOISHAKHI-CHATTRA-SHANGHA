import Link from 'next/link'
import { Radio } from 'lucide-react'
import { MatchLine } from '@/components/bpl/match-line'
import { AssignScorer, DeleteMatch, LockButton, MatchForm } from '@/components/bpl/match-tools'
import { NoSeason } from '@/components/bpl/no-season'
import { Button } from '@/components/ui/button'
import { Empty, PageHead, Panel } from '@/components/ui/display'
import { Select } from '@/components/ui/form'
import { TabLinks } from '@/components/ui/tabs'
import { loadChoices } from '@/lib/admin-data'
import { getMatches, getScorers, getTeams, getTournaments, openBpl } from '@/lib/bpl/data'
import { isDone, nameOf } from '@/lib/bpl/text'
import type { Row } from '@/lib/utils'

const GROUPS: Record<string, string[]> = { all: ['scheduled', 'live', 'completed', 'locked'], scheduled: ['scheduled'], live: ['live'], done: ['completed', 'locked'] }
export default async function Matches({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { t, f, season, editable } = await openBpl('/admin/bpl/matches'); const q = await searchParams
  if (!season) return <NoSeason />
  const tab = Object.hasOwn(GROUPS, q.tab ?? '') ? q.tab! : 'all'
  const [all, teams, tournaments, scorers, choices] = await Promise.all([getMatches(season.id, { tournament: q.tournament }), getTeams(season.id), getTournaments(season.id), getScorers(), loadChoices(['members'], f, t)])
  const of = (key: string) => all.filter((m) => GROUPS[key].includes(m.status)); const list = of(tab); const options = teams.map((x) => ({ value: x.id as string, label: nameOf(x, f) })); const umpires = choices.members ?? []
  const people = (m: Row) => scorers.map((s) => ({ id: s.id as string, name: s.full_name as string, level: s.primary.includes(m.id) ? 'primary' : s.read_only.includes(m.id) ? 'read_only' : 'none' }))
  const names: Record<string, string> = { all: t('সব', 'All'), scheduled: t('নির্ধারিত', 'Scheduled'), live: t('লাইভ', 'Live'), done: t('সমাপ্ত', 'Completed') }
  return (
    <>
      <PageHead title={t('ম্যাচ', 'Matches')} action={editable && <MatchForm tournaments={tournaments} teams={options} umpires={umpires} />}>{t('সময়, ভেন্যু, আম্পায়ার ও স্কোরার ঠিক করুন।', 'Set the time, venue, umpire and scorer.')}</PageHead>
      <TabLinks label={t('অবস্থা', 'Status')} current={tab} tabs={Object.keys(GROUPS).map((key) => ({ key, label: names[key], href: `/admin/bpl/matches?tab=${key}${q.tournament ? `&tournament=${encodeURIComponent(q.tournament)}` : ''}`, count: f.num(of(key).length) }))} />
      {tournaments.length > 1 && <form className="mb-4 flex gap-2"><input type="hidden" name="tab" value={tab} /><Select name="tournament" defaultValue={q.tournament ?? ''} aria-label={t('টুর্নামেন্ট', 'Tournament')} className="w-64"><option value="">{t('সব টুর্নামেন্ট', 'All tournaments')}</option>{tournaments.map((x) => <option key={x.id} value={x.id}>{nameOf(x, f)}</option>)}</Select><Button type="submit" variant="outline">{t('দেখুন', 'Show')}</Button></form>}
      <Panel flush>{list.length ? <ul className="divide-y">{list.map((m) => { const done = isDone(m); const live = m.status === 'live'; const open = editable && !m.is_locked; return (
        <MatchLine key={m.id} match={m} t={t} f={f}>
          {(done || live || (editable && m.team_a_id && m.team_b_id)) && <Button asChild size="sm" variant={done ? 'outline' : live ? 'danger' : 'primary'}><Link href={`/admin/bpl/scoring/${m.id}`}>{!done && <Radio aria-hidden />}{done ? t('স্কোরকার্ড', 'Scorecard') : live ? t('লাইভ স্কোরিং', 'Live scoring') : t('ম্যাচ শুরু', 'Start match')}</Link></Button>}
          {open && <MatchForm match={m} tournaments={tournaments} teams={options} umpires={umpires} />}{open && !done && <AssignScorer match={m} scorers={people(m)} />}{editable && <LockButton match={m} />}{open && m.status === 'scheduled' && <DeleteMatch match={m} />}
        </MatchLine>) })}</ul> : <Empty title={t('কোনো ম্যাচ নেই', 'No matches here')} action={!all.length && <Button asChild variant="outline"><Link href="/admin/bpl/tournaments">{t('টুর্নামেন্ট থেকে সূচি তৈরি করুন', 'Generate fixtures from a tournament')}</Link></Button>} />}</Panel>
    </>
  )
}
