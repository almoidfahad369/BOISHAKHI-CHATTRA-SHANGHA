import Link from 'next/link'
import { DeleteTournament, FixtureForm, TournamentForm } from '@/components/bpl/match-tools'
import { NoSeason } from '@/components/bpl/no-season'
import { Button } from '@/components/ui/button'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { getMatches, getSettings, getTeams, getTournaments, openBpl } from '@/lib/bpl/data'
import { isDone, nameOf } from '@/lib/bpl/text'
import { todayInDhaka } from '@/lib/i18n'
import { label } from '@/lib/labels'

export default async function Tournaments() {
  const { t, f, season, editable } = await openBpl('/admin/bpl/tournaments')
  if (!season) return <NoSeason />
  const [list, matches, teams, settings] = await Promise.all([getTournaments(season.id), getMatches(season.id), getTeams(season.id), getSettings(season.id)])
  return (
    <>
      <PageHead title={t('টুর্নামেন্ট', 'Tournaments')} action={editable && <TournamentForm season={season.id} overs={settings.overs_per_match} />}>{t('টুর্নামেন্ট তৈরি করে সূচি বানান। পরে প্রতিটি ম্যাচের সময় ও ভেন্যু বদলানো যায়।', 'Create a tournament and generate its fixtures. Each match can be rescheduled later.')}</PageHead>
      {list.length ? <div className="grid gap-4">{list.map((x) => { const own = matches.filter((m) => m.tournament_id === x.id); const started = own.some((m) => m.status !== 'scheduled' || m.is_locked); const done = own.filter(isDone).length; return (
        <Panel key={x.id}><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-xl">{nameOf(x, f)}</h2><p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground"><Badge tone="green">{label('bplFormat', x.format, t)}</Badge><span>{t(`${f.num(x.overs_per_match)} ওভার`, `${x.overs_per_match} overs`)}, {own.length ? t(`${f.num(own.length)}টি ম্যাচ, ${f.num(done)}টি শেষ`, `${own.length} matches, ${done} completed`) : t('সূচি তৈরি হয়নি', 'no fixtures yet')}</span></p></div>
          <div className="flex flex-wrap gap-2">{!!own.length && <Button asChild size="sm"><Link href={`/admin/bpl/matches?tournament=${x.id}`}>{t('ম্যাচ দেখুন', 'View matches')}</Link></Button>}{editable && <>{!started && <FixtureForm tournament={x} teams={teams} existing={own.length} today={todayInDhaka()} />}<TournamentForm tournament={x} season={season.id} overs={x.overs_per_match} fixed={!!own.length} />{!started && <DeleteTournament tournament={x} />}</>}</div></div></Panel>) })}</div>
        : <Panel><Empty title={t('এখনো কোনো টুর্নামেন্ট নেই', 'No tournaments yet')}>{t('রাউন্ড রবিন, নকআউট, অথবা গ্রুপ ও নকআউট ফরম্যাট বাছাই করা যায়।', 'Choose round robin, knockout, or groups followed by a knockout.')}</Empty></Panel>}
    </>
  )
}
