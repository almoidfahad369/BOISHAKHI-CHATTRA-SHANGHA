import Link from 'next/link'
import { CalendarDays, MapPin } from 'lucide-react'
import { LiveRefresh } from '@/components/live-refresh'
import { LiveHome } from '@/components/live/live-home'
import { LotteryHome } from '@/components/live/lottery-public'
import { HeroCrest, Rise } from '@/components/site/hero-motion'
import { NoticeList } from '@/components/site/notice-list'
import { SectionHead } from '@/components/site/section-head'
import { MatchCard } from '@/components/sports/match-card'
import { Button } from '@/components/ui/button'
import { Badge, Empty } from '@/components/ui/display'
import { mediaUrl } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'
import { label } from '@/lib/labels'
import { getActive, getActiveLottery } from '@/lib/live/data'
import { db } from '@/lib/supabase/server'

export default async function Home() {
  const { t, f } = await getI18n()
  const client = await db()
  const now = new Date().toISOString()
  const [club, stats, live, lottery, next, last, tournaments, notices, news, events] = await Promise.all([
    client.from('club_profile').select('*').maybeSingle(), client.rpc('public_stats'),
    getActive(),
    getActiveLottery(),
    client.from('match_list').select('*').eq('status', 'scheduled').gte('scheduled_at', now).order('scheduled_at').limit(3),
    client.from('match_list').select('*').eq('status', 'completed').order('completed_at', { ascending: false }).limit(3),
    client.from('tournament_list').select('*').in('status', ['registration', 'auction', 'ongoing']).order('start_date').limit(6),
    client.from('notices').select('*').order('is_pinned', { ascending: false }).order('published_at', { ascending: false }).limit(4),
    client.from('news').select('*').order('published_at', { ascending: false }).limit(3),
    client.from('events').select('*').eq('audience', 'public').gte('starts_at', now).order('starts_at').limit(4),
  ])
  const matches = [...(next.data ?? []), ...(last.data ?? [])].slice(0, 3)
  const list = tournaments.data ?? []
  const featured = list.find((x) => x.status === 'registration') ?? list.find((x) => x.status === 'auction') ?? list[0]
  const [lead, ...restNews] = news.data ?? []
  const c = club.data
  const counters: [string, number][] = [
    [t('নিবন্ধিত সদস্য', 'Registered members'), stats.data?.members], [t('টুর্নামেন্ট', 'Tournaments'), stats.data?.tournaments], [t('সম্পন্ন ম্যাচ', 'Matches played'), stats.data?.matches], [t('বছরের পথচলা', 'Years since founding'), stats.data?.years],
  ]
  return (
    <>
      <LiveRefresh tables={['matches']} poll={120} />
      <section className="stadium relative isolate overflow-hidden">
        <img src="/images/hero-ground.jpg" alt="" className="absolute inset-0 -z-10 size-full object-cover object-[70%_60%]" fetchPriority="high" />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(4,23,13,.92),rgba(4,23,13,.72)_55%,rgba(4,23,13,.35)),linear-gradient(0deg,#04170d,transparent_45%)]" aria-hidden />
        <div className="shell grid items-center gap-8 pb-10 pt-10 lg:grid-cols-[1fr_24rem] lg:pb-14 lg:pt-16">
          <div className="lg:hidden"><HeroCrest /></div>
          <Rise>
            <h1 className="font-display text-[clamp(2.9rem,8.5vw,6rem)] font-extrabold leading-[1.02]">{f.pick(c) || t('বৈশাখী ছাত্র সংঘ', 'Boishakhi Chhatra Shangha')}</h1>
            <p className="mt-4 font-display text-[clamp(1.5rem,3.4vw,2.3rem)] font-semibold text-gold">{f.pick(c, 'motto')}</p>
            <p className="mt-3 text-lg text-white/90">{f.pick(c, 'address')}। {t('স্থাপিত', 'Founded')} {c && f.digits(c.founded_year)}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg" variant="gold"><Link href="/register">{t('সদস্য হতে আবেদন করুন', 'Apply for membership')}</Link></Button>
              <Button asChild size="lg" variant="onDark"><Link href="/tournaments">{t('টুর্নামেন্ট দেখুন', 'See tournaments')}</Link></Button>
            </div>
          </Rise>
          <div className="hidden lg:block"><HeroCrest /></div>
        </div>
        {matches.length > 0 && (
          <div className="shell pb-10"><h2 className="mb-3 text-xl">{next.data?.length ? t('সামনের ম্যাচ', 'Next matches') : t('সর্বশেষ ফল', 'Latest results')}</h2>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{matches.map((m) => <MatchCard key={m.id} match={m} showTournament className="glass" />)}</div>
          </div>
        )}
      </section>

      <section className="border-b" aria-label={t('ক্লাব এক নজরে', 'The club at a glance')}>
        <dl className="shell grid grid-cols-2 md:grid-cols-4">
          {counters.map(([k, v]) => <div key={k} className="flex flex-col-reverse justify-end border-border py-7 md:border-l md:pl-6 md:first:border-l-0 md:first:pl-0"><dt className="text-muted-foreground">{k}</dt><dd className="tnum text-5xl font-extrabold leading-none text-brand">{f.num(v ?? 0)}</dd></div>)}
        </dl>
      </section>

      {featured && (
        <section className="shell pt-14">
          <div className="grid overflow-hidden rounded-lg bg-brand text-white md:grid-cols-[1fr_auto]">
            <div className="p-6 sm:p-9">
              <Badge tone="gold" className="bg-gold text-[#10231a]">{label('tournamentStatus', featured.status, t)}</Badge>
              <h2 className="mt-3 text-3xl sm:text-5xl">{f.pick(featured)}</h2>
              <p className="mt-3 max-w-[55ch] text-white/90">{f.pick(featured, 'description')}</p>
              <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-white/90">
                {featured.start_date && <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4" aria-hidden />{f.date(featured.start_date)}</span>}
                {featured.venue_bn && <span className="inline-flex items-center gap-1.5"><MapPin className="size-4" aria-hidden />{f.pick(featured, 'venue')}</span>}
              </p>
            </div>
            <div className="flex flex-col justify-end gap-3 p-6 pt-0 sm:p-9 md:pt-9">
              {featured.status === 'auction' && <Button asChild variant="gold"><Link href={`/auction/${featured.id}`}>{t('নিলাম কক্ষে যান', 'Go to the auction room')}</Link></Button>}
              {featured.status === 'registration' && <Button asChild variant="gold"><Link href="/portal/tournaments">{t('খেলোয়াড় নিবন্ধন করুন', 'Register as a player')}</Link></Button>}
              <Button asChild variant="onDark"><Link href={`/tournaments/${featured.id}`}>{t('সূচি ও দল দেখুন', 'Fixtures and teams')}</Link></Button>
            </div>
          </div>
        </section>
      )}

      <LiveHome initial={live} />

      <LotteryHome initial={lottery} />

      <div className="shell grid gap-12 py-14 lg:grid-cols-[1.35fr_1fr]">
        <section>
          <SectionHead title={t('ক্লাবের সংবাদ', 'Club news')} href="/news" more={t('সব সংবাদ', 'All news')} />
          {!lead ? <Empty title={t('এখনো কোনো সংবাদ প্রকাশ হয়নি', 'No news yet')} className="rounded-lg border" /> : (
            <div>
              <Link href={`/news/${lead.id}`} className="group block">
                <img src={mediaUrl(lead.cover_url) ?? '/images/hero-ground.jpg'} alt="" className="aspect-[2/1] w-full rounded-lg object-cover" loading="lazy" />
                <h3 className="mt-4 text-2xl group-hover:text-brand sm:text-3xl">{f.pick(lead, 'title')}</h3>
                <p className="mt-1.5 max-w-[60ch] text-muted-foreground">{f.pick(lead, 'summary')}</p>
                <time className="mt-1 block text-[0.95rem] text-muted-foreground" dateTime={lead.published_at}>{f.date(lead.published_at)}</time>
              </Link>
              <ul className="mt-6 divide-y border-t">{restNews.map((n) => <li key={n.id}><Link href={`/news/${n.id}`} className="group flex items-baseline justify-between gap-6 py-3.5"><span className="font-display text-lg font-semibold group-hover:text-brand">{f.pick(n, 'title')}</span><time className="whitespace-nowrap text-[0.95rem] text-muted-foreground" dateTime={n.published_at}>{f.dayMonth(n.published_at)}</time></Link></li>)}</ul>
            </div>
          )}
        </section>
        <section>
          <SectionHead title={t('নোটিশ বোর্ড', 'Notice board')} href="/notices" more={t('সব নোটিশ', 'All notices')} />
          {notices.data?.length ? <div className="border-t"><NoticeList notices={notices.data} /></div> : <Empty title={t('এখন কোনো নোটিশ নেই', 'No notices right now')} className="rounded-lg border" />}
          {!!events.data?.length && (
            <div className="mt-10"><SectionHead title={t('সামনের ইভেন্ট', 'Coming up')} href="/events" more={t('ক্যালেন্ডার', 'Calendar')} />
              <ul className="divide-y border-t">{events.data.map((e) => <li key={e.id} className="py-3"><p className="font-display text-lg font-semibold">{f.pick(e, 'title')}</p><p className="text-muted-foreground">{f.dateTime(e.starts_at)}{e.location_bn && `, ${f.pick(e, 'location')}`}</p></li>)}</ul>
            </div>
          )}
        </section>
      </div>

      <section className="border-t bg-muted">
        <div className="shell grid items-center gap-8 py-12 lg:grid-cols-[1fr_1.4fr]">
          <div><h2 className="text-3xl">{t('সদস্য হবেন যেভাবে', 'How membership works')}</h2><p className="mt-2 text-muted-foreground">{t('মোবাইল থেকেই আবেদন করা যায়। লাগবে একটি ছবি, ঠিকানা ও মোবাইল নম্বর।', 'Apply from your phone. You need a photo, your address and a mobile number.')}</p><Button asChild className="mt-5"><Link href="/register">{t('আবেদন শুরু করুন', 'Start your application')}</Link></Button></div>
          <ol className="grid gap-3 sm:grid-cols-3">
            {[[t('আবেদন', 'Apply'), t('তথ্য ও ছবি জমা দিন, আবেদন নম্বর নিন।', 'Submit your details and keep the application number.')], [t('এলাকা যাচাই', 'Area check'), t('মেম্বার অ্যাডমিন ঠিকানা মিলিয়ে দেখেন।', 'The Member Admin verifies your address.')], [t('কমিটির অনুমোদন', 'Approval'), t('সদস্য নম্বর ও ডিজিটাল কার্ড পেয়ে যান।', 'You receive a member ID and digital card.')]].map(([h, b], i) => (
              <li key={h} className="rounded-lg border bg-card p-5"><span className="tnum text-3xl font-extrabold text-[#d90429]">{f.num(i + 1)}</span><h3 className="mt-1 text-xl">{h}</h3><p className="mt-1 text-muted-foreground">{b}</p></li>
            ))}
          </ol>
        </div>
      </section>
    </>
  )
}
