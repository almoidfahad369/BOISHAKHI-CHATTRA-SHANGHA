import type { Metadata } from 'next'
import Link from 'next/link'
import { Trophy } from 'lucide-react'
import { LiveList } from '@/components/live/live-home'
import { Badge, Empty, PageHead } from '@/components/ui/display'
import { TabLinks } from '@/components/ui/tabs'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { competitionHref, getActive, getCompetitions, type Competition } from '@/lib/live/data'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('টুর্নামেন্ট', 'Tournaments') } }
const kindOf = (x: Competition) => (x.type === 'bpl' ? 'bpl' : x.engine === 'football' || x.engine === 'badminton' ? x.engine : 'other')

export default async function Tournaments({ searchParams }: { searchParams: Promise<{ sport?: string }> }) {
  const [{ t, f }, q, all, active] = await Promise.all([getI18n(), searchParams, getCompetitions(), getActive()])
  const kinds = [['bpl', t('BPL ক্রিকেট', 'BPL Cricket')], ['football', t('ফুটবল', 'Football')], ['badminton', t('ব্যাডমিন্টন', 'Badminton')], ['other', t('অন্যান্য', 'Other')]] as const
  const kind = kinds.find(([k]) => k === q.sport)?.[0]
    ?? kinds.find(([k]) => all.some((x) => kindOf(x) === k && x.status === 'ongoing'))?.[0]
    ?? kinds.find(([k]) => all.some((x) => kindOf(x) === k))?.[0]
    ?? 'bpl'
  const list = all.filter((x) => kindOf(x) === kind)
  const now = list.filter((x) => x.status !== 'completed' && x.status !== 'cancelled')
  const past = [...Map.groupBy(list.filter((x) => x.status === 'completed'), (x) => x.year as number)]
  /** BPL rows name their parent season; other sports show their tournament format. */
  const describe = (x: Competition) => {
    if (x.type !== 'bpl') return label('tournamentFormat', x.format, t)
    const season = f.pick({ name_bn: x.season_name_bn ?? '', name_en: x.season_name_en ?? '' })
    return `${season || f.pick(x, 'sport')} · ${label('bplFormat', x.format, t)}`
  }
  const item = (x: Competition) => (
    <li key={x.id}><Link href={competitionHref(x)} className="group grid gap-x-6 gap-y-2 py-5 sm:grid-cols-[1fr_auto] sm:items-center">
      <div><h3 className="text-2xl group-hover:text-primary">{f.pick(x)}</h3><p className="mt-1 text-muted-foreground">{f.pick(x, 'sport')}, {describe(x)}{x.start_date && <>, {f.date(x.start_date)}</>}</p>
        {x.champion_bn && <p className="mt-1.5 inline-flex items-center gap-2 font-semibold text-gold"><Trophy className="size-4" aria-hidden />{x.season_id && x.season_id !== x.id ? t('মৌসুমের চ্যাম্পিয়ন', 'Season champion') : t('চ্যাম্পিয়ন', 'Champions')} {f.pick(x, 'champion')}{x.runner_bn && <span className="font-normal text-muted-foreground">({t('রানার্সআপ', 'runners-up')} {f.pick(x, 'runner')})</span>}</p>}</div>
      <div className="flex items-center gap-5 text-muted-foreground">{x.team_count > 0 && <span>{t(`${f.num(x.team_count)} দল`, `${x.team_count} teams`)}</span>}{x.match_count > 0 && <span>{t(`${f.num(x.match_count)} ম্যাচ`, `${x.match_count} matches`)}</span>}<Badge tone={TONE[x.status] ?? 'neutral'}>{label('tournamentStatus', x.status, t)}</Badge></div>
    </Link></li>)
  return (
    <div className="stadium min-h-[70dvh]"><div className="shell py-10">
      <PageHead title={t('টুর্নামেন্ট', 'Tournaments')}>{t('ক্লাবের সব আসর: BPL ক্রিকেট, ফুটবল, ব্যাডমিন্টন ও অন্য খেলা।', 'Every competition of the club: BPL cricket, football, badminton and the other sports.')} <Link href="/bpl" className="font-semibold text-primary underline underline-offset-4">{t('BPL দেখুন', 'Go to BPL')}</Link></PageHead>
      <LiveList initial={active} className="mb-8" />
      <TabLinks label={t('খেলা', 'Sport')} current={kind} tabs={kinds.map(([key, text]) => ({ key, href: `/tournaments?sport=${key}`, label: text, count: String(f.num(all.filter((x) => kindOf(x) === key).length)) }))} />
      {!list.length && <Empty title={t('এই খেলার কোনো টুর্নামেন্ট নেই', 'No tournaments in this sport')} className="rounded-lg border">{t('নতুন টুর্নামেন্ট ঘোষণা হলে এখানে দেখা যাবে।', 'New tournaments will appear here when they are announced.')}</Empty>}
      {!!now.length && <section className="mb-10"><h2 className="mb-3 text-3xl">{t('চলমান ও আসন্ন', 'Current and upcoming')}</h2><ul className="divide-y border-y">{now.map(item)}</ul></section>}
      {past.map(([year, rows]) => <section key={year} className="mb-10"><h2 className="mb-3 text-3xl text-muted-foreground">{t('আসর', 'Season')} <span className="tnum">{f.digits(year)}</span></h2><ul className="divide-y border-y">{rows.map(item)}</ul></section>)}
    </div></div>
  )
}
