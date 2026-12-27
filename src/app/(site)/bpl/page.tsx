import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Trophy } from 'lucide-react'
import { Leaders, MatchList, Rules, SponsorRow, SquadList, Standings, coming, recent } from '@/components/live/competition'
import { LiveList } from '@/components/live/live-home'
import { LotteryHome } from '@/components/live/lottery-public'
import { isOn } from '@/components/live/text'
import { GalleryGrid } from '@/components/site/gallery-grid'
import { SectionHead } from '@/components/site/section-head'
import { Button } from '@/components/ui/button'
import { Empty } from '@/components/ui/display'
import { TabLinks } from '@/components/ui/tabs'
import { mediaUrl } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'
import { competitionHref, getActive, getActiveLottery, getBplAwards, getBplSeasons, getBplTournaments, getFixtures, getGallery, getLeaderboards, getSponsors, getSquads, getStandings } from '@/lib/live/data'

export async function generateMetadata(): Promise<Metadata> { const { t } = await getI18n(); return { title: t('BPL ক্রিকেট', 'BPL Cricket'), description: t('বৈশাখী প্রিমিয়ার লিগের লাইভ স্কোর, সূচি, পয়েন্ট টেবিল, দল ও পরিসংখ্যান।', 'Live scores, fixtures, points table, squads and statistics of the Boishakhi Premier League.') } }

export default async function Bpl({ searchParams }: { searchParams: Promise<{ tab?: string; season?: string; tournament?: string }> }) {
  const [{ t, f }, q, seasons, tournaments, active, lottery] = await Promise.all([getI18n(), searchParams, getBplSeasons(), getBplTournaments(), getActive(), getActiveLottery()])
  const requestedTournament = q.tournament ? tournaments.find((x) => x.id === q.tournament) : undefined
  if (q.tournament && !requestedTournament) notFound()
  const requestedSeason = q.season ? seasons.find((s) => s.id === q.season) : undefined
  if (q.season && !requestedSeason) notFound()
  const season = requestedSeason ?? (requestedTournament ? seasons.find((s) => s.id === requestedTournament.season_id) : undefined) ?? seasons.find((s) => s.status === 'ongoing') ?? seasons[0]
  if (!season) return <div className="stadium min-h-[70dvh]"><div className="shell py-16"><h1 className="text-4xl sm:text-6xl">{t('বৈশাখী প্রিমিয়ার লিগ', 'Boishakhi Premier League')}</h1><Empty className="mt-8 rounded-lg border" title={t('পরের মৌসুম শিগগিরই ঘোষণা হবে', 'The next season will be announced soon')} action={<Button asChild><Link href="/membership">{t('সদস্য হয়ে খেলুন', 'Join the club to play')}</Link></Button>} /></div></div>
  const tournament = requestedTournament?.season_id === season.id ? requestedTournament : undefined
  if (requestedTournament && !tournament) notFound()
  const scope = tournament ?? season
  const seasonTournaments = tournaments.filter((x) => x.season_id === season.id)
  const [matches, table, squads, boards, sponsors, photos, awards] = await Promise.all([getFixtures('bpl', scope.id), getStandings('bpl', scope.id), getSquads('bpl', scope.id), getLeaderboards('bpl', scope.id), getSponsors('bpl'), getGallery('bpl'), getBplAwards(season.id)])
  const open = season.applications_open && (!season.application_deadline || new Date(season.application_deadline) > new Date()); const next = coming(matches); const done = recent(matches); const live = active.filter((m) => m.scope === 'bpl' && (tournament ? m.competition.id === tournament.id : m.seasonId === season.id))
  const now = seasons.find((s) => s.status === 'ongoing')?.id ?? seasons[0].id
  const href = (tab: string) => {
    const params = new URLSearchParams(); if (tab !== 'home') params.set('tab', tab)
    if (season.id !== now || tournament) params.set('season', season.id); if (tournament) params.set('tournament', tournament.id)
    return `/bpl?${params}`
  }
  const tabs = [['home', t('এক নজরে', 'Overview')], ['fixtures', t('সূচি', 'Fixtures')], ['table', t('পয়েন্ট টেবিল', 'Points table')], ['results', t('ফল ও স্কোরকার্ড', 'Results')], ['teams', t('দল ও স্কোয়াড', 'Teams')], ['leaders', t('সেরা খেলোয়াড়', 'Leaders')], ['rules', t('নিয়মাবলি', 'Rules')], ['gallery', t('গ্যালারি', 'Gallery')]] as const
  const tab = tabs.find(([k]) => k === q.tab)?.[0] ?? 'home'
  const grid = photos.length ? <GalleryGrid items={photos.map((g) => ({ id: g.id, kind: g.kind, title: f.pick(g, 'title'), date: f.date(g.taken_on), url: mediaUrl(g.media_url)! }))} /> : <Empty title={t('BPL-এর ছবি এখনো যোগ হয়নি', 'No BPL photos yet')} className="rounded-lg border" />
  return (
    <div className="stadium bpl min-h-[70dvh]">
      <header className="relative isolate overflow-hidden"><img src={mediaUrl(season.banner_url) ?? '/images/hero-ground.jpg'} alt="" className="absolute inset-0 -z-10 size-full object-cover object-[70%_60%]" fetchPriority="high" /><div className="absolute inset-0 -z-10 bg-[linear-gradient(95deg,rgba(4,23,13,.95),rgba(6,53,26,.8)_55%,rgba(4,23,13,.4))]" aria-hidden />
        <div className="shell py-10 sm:py-14">
          <h1 className="max-w-[18ch] font-display text-[clamp(2.4rem,7vw,5rem)] font-extrabold leading-[1.05]">{tournament ? f.pick(tournament) : f.pick(season)}</h1>
          <p className="mt-3 max-w-[60ch] text-lg text-white/90">{tournament ? <><Link href={`/bpl?season=${season.id}`} className="underline underline-offset-4">{f.pick(season)}</Link>{` · ${t('টুর্নামেন্ট', 'Tournament')}`}</> : open ? t(`খেলোয়াড় আবেদন চলছে${season.application_deadline ? `, শেষ সময় ${f.dateTime(new Date(new Date(season.application_deadline).getTime() - 60_000))}` : ''}।`, `Player applications are open${season.application_deadline ? ` until ${f.dateTime(new Date(new Date(season.application_deadline).getTime() - 60_000))}` : ''}.`) : season.status === 'completed' ? t('এই মৌসুম শেষ হয়েছে।', 'This season is over.') : t('ক্লাবের নিজস্ব ক্রিকেট লিগ।', 'The club’s own cricket league.')}</p>
          <div className="mt-6 flex flex-wrap gap-3">{open && <Button asChild size="lg" variant="gold"><Link href="/portal/bpl">{t('BPL-এ খেলতে আবেদন করুন', 'Apply to play in BPL')}</Link></Button>}<Button asChild size="lg" variant={open ? 'onDark' : 'gold'}><Link href="/membership">{t('ক্লাবের সদস্য হোন', 'Join the club')}</Link></Button></div>
          {awards.champion && <p className="mt-6 flex items-center gap-3 font-display text-2xl font-bold text-gold"><Trophy className="size-8" aria-hidden />{tournament ? t('মৌসুমের চ্যাম্পিয়ন', 'Season champion') : t('চ্যাম্পিয়ন', 'Champions')}: {f.pick(awards.champion)}{awards.runner && <span className="text-lg font-medium text-white/85">{t('রানার্সআপ', 'Runners-up')}: {f.pick(awards.runner)}</span>}</p>}
          {!!sponsors.length && <div className="mt-8"><SponsorRow dark sponsors={sponsors} title={t('সহযোগিতায়', 'Supported by')} /></div>}
        </div><div className="bpl-stripe" aria-hidden />
      </header>
      <div className="shell py-7">
        {!!seasonTournaments.length && <nav aria-label={t('এই মৌসুমের টুর্নামেন্ট', 'Tournaments in this season')} className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-b pb-4">
          <Link href={`/bpl?season=${season.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">{t('মৌসুমের এক নজরে', 'Season overview')}</Link>
          {seasonTournaments.map((x) => <Link key={x.id} href={competitionHref(x)} className={tournament?.id === x.id ? 'font-bold text-primary' : 'text-muted-foreground hover:text-primary'}>{f.pick(x)}</Link>)}
        </nav>}
        {(live.length > 0 || season.status === 'ongoing') && <LiveList initial={active} only={{ scope: 'bpl', ...(tournament ? { competition: tournament.id } : { season: season.id }) }} className="mb-8" />}
        <LotteryHome initial={lottery} />
        <TabLinks label="BPL" current={tab} tabs={tabs.map(([key, label]) => ({ key, label, href: href(key) }))} />
        {tab === 'home' && <div className="grid gap-12">
          <section><SectionHead title={next.length ? t('সামনের ম্যাচ', 'Next matches') : t('সর্বশেষ ফল', 'Latest results')} href={href(next.length ? 'fixtures' : 'results')} more={t('সব দেখুন', 'See all')} /><MatchList matches={(next.length ? next : done).slice(0, 3)} empty={t('সূচি এখনো প্রকাশ হয়নি', 'Fixtures have not been published yet')} /></section>
          <section><SectionHead title={t('পয়েন্ট টেবিল', 'Points table')} href={href('table')} more={t('পুরো টেবিল', 'Full table')} /><Standings rows={table.slice(0, 6)} nrr /></section>
          <section><SectionHead title={t('সেরা খেলোয়াড়', 'Leaders')} href={href('leaders')} more={t('সব তালিকা', 'All lists')} /><Leaders boards={{ runs: boards.runs ?? [], wickets: boards.wickets ?? [] }} limit={5} /></section>
          {!!photos.length && <section><SectionHead title={t('গ্যালারি', 'Gallery')} href={href('gallery')} more={t('সব ছবি', 'All photos')} />{grid}</section>}
        </div>}
        {tab === 'fixtures' && <MatchList matches={[...matches.filter(isOn), ...next]} empty={t('সামনে কোনো ম্যাচ নেই', 'No matches ahead')} />}
        {tab === 'table' && <><Standings rows={table} nrr /><p className="mt-3 text-muted-foreground">{t('পয়েন্ট সমান হলে নেট রান রেট বেশি যার, সে এগিয়ে।', 'When points are level, the higher net run rate goes ahead.')}</p></>}
        {tab === 'results' && <MatchList matches={done} empty={t('এখনো কোনো ম্যাচ শেষ হয়নি', 'No match has finished yet')} />}
        {tab === 'teams' && <SquadList squads={squads} />}{tab === 'leaders' && <Leaders boards={boards} />}{tab === 'rules' && <Rules text={f.pick(season, 'rules')} />}{tab === 'gallery' && grid}
        {seasons.length > 1 && <nav aria-label={t('অন্য মৌসুম', 'Other seasons')} className="mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 border-t pt-5"><span className="text-muted-foreground">{t('অন্য মৌসুম', 'Other seasons')}</span>{seasons.filter((s) => s.id !== season.id).map((s) => <Link key={s.id} href={`/bpl?season=${s.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">{f.pick(s)}</Link>)}</nav>}
      </div>
    </div>
  )
}
