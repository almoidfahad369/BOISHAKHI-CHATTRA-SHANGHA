import type { Metadata } from 'next'
import Link from 'next/link'
import { Trophy } from 'lucide-react'
import { Badge, Empty, PageHead } from '@/components/ui/display'
import { TabLinks } from '@/components/ui/tabs'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { db } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('টুর্নামেন্ট', 'Tournaments') } }

export default async function Tournaments({ searchParams }: { searchParams: Promise<{ tab?: string; sport?: string }> }) {
  const { t, f } = await getI18n(); const q = await searchParams; const archive = q.tab === 'archive'; const client = await db()
  let query = client.from('tournament_list').select('*')
  query = archive ? query.eq('status', 'completed') : query.in('status', ['registration', 'auction', 'ongoing'])
  if (q.sport) query = query.eq('sport_key', q.sport)
  const [{ data }, { data: sports }] = await Promise.all([query.order('year', { ascending: false }).order('start_date', { ascending: false }).limit(100), client.from('sports').select('*').eq('is_active', true).order('sort_order')])
  const href = (sport?: string) => `/tournaments?${new URLSearchParams({ ...(archive ? { tab: 'archive' } : {}), ...(sport ? { sport } : {}) })}`
  const byYear = Map.groupBy((data ?? []) as Row[], (x) => x.year as number)
  return (
    <div className="stadium min-h-[70dvh]"><div className="shell py-10">
      <PageHead title={t('টুর্নামেন্ট', 'Tournaments')} />
      <TabLinks label={t('টুর্নামেন্ট', 'Tournaments')} current={archive ? 'archive' : 'active'} tabs={[{ key: 'active', href: '/tournaments', label: t('চলমান ও আসন্ন', 'Current and upcoming') }, { key: 'archive', href: '/tournaments?tab=archive', label: t('আগের আসর', 'Past seasons') }]} />
      <div className="mb-8 flex flex-wrap gap-2" role="group" aria-label={t('খেলা অনুযায়ী বাছাই', 'Filter by sport')}>
        {[{ key: '', name_bn: 'সব খেলা', name_en: 'All sports' }, ...(sports ?? [])].map((s) => <Link key={s.key} href={href(s.key)} aria-current={(q.sport ?? '') === s.key ? 'true' : undefined} className="rounded-md border px-3 py-1.5 font-medium text-muted-foreground hover:text-foreground aria-[current]:border-primary aria-[current]:bg-primary aria-[current]:text-primary-foreground">{f.pick(s)}</Link>)}
      </div>
      {!data?.length ? <Empty title={archive ? t('আগের কোনো আসরের তথ্য নেই', 'No past seasons recorded') : t('এখন কোনো টুর্নামেন্ট চলছে না', 'No tournaments are running')} className="rounded-lg border">{t('নতুন টুর্নামেন্ট ঘোষণা হলে এখানে দেখা যাবে।', 'New tournaments will appear here when they are announced.')}</Empty>
        : [...byYear].map(([year, list]) => (
          <section key={year} className="mb-10"><h2 className="tnum mb-3 text-3xl text-muted-foreground">{f.digits(year)}</h2>
            <ul className="divide-y border-y">{list.map((x) => (
              <li key={x.id}><Link href={`/tournaments/${x.id}`} className="group grid gap-x-6 gap-y-2 py-5 sm:grid-cols-[1fr_auto] sm:items-center">
                <div><h3 className="text-2xl group-hover:text-primary">{f.pick(x)}</h3><p className="mt-1 text-muted-foreground">{f.pick(x, 'sport')}, {label('tournamentFormat', x.format, t)}{x.start_date && <>, {f.date(x.start_date)}</>}</p>
                  {x.champion_bn && <p className="mt-1.5 inline-flex items-center gap-2 font-semibold text-gold"><Trophy className="size-4" aria-hidden />{t('চ্যাম্পিয়ন', 'Champions')} {f.pick(x, 'champion')}{x.runner_bn && <span className="font-normal text-muted-foreground">({t('রানার্সআপ', 'runners-up')} {f.pick(x, 'runner')})</span>}</p>}</div>
                <div className="flex items-center gap-5 text-muted-foreground">{x.team_count > 0 && <span>{t(`${f.num(x.team_count)} দল`, `${x.team_count} teams`)}</span>}{x.match_count > 0 && <span>{t(`${f.num(x.match_count)} ম্যাচ`, `${x.match_count} matches`)}</span>}<Badge tone={TONE[x.status]}>{label('tournamentStatus', x.status, t)}</Badge></div>
              </Link></li>))}</ul>
          </section>))}
    </div></div>
  )
}
