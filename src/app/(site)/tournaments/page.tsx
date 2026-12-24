import type { Metadata } from 'next'
import Link from 'next/link'
import { Trophy } from 'lucide-react'
import { LiveList } from '@/components/live/live-home'
import { Badge, Empty, PageHead } from '@/components/ui/display'
import { TabLinks } from '@/components/ui/tabs'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { getActive } from '@/lib/live/data'
import { db } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('টুর্নামেন্ট', 'Tournaments') } }
const kindOf = (x: Row) => (x.engine === 'football' || x.engine === 'badminton' ? (x.engine as string) : 'other')

export default async function Tournaments({ searchParams }: { searchParams: Promise<{ sport?: string }> }) {
  const [{ t, f }, q, client, active] = await Promise.all([getI18n(), searchParams, db(), getActive()])
  const all = ((await client.from('tournament_list').select('*').neq('status', 'draft').order('year', { ascending: false }).order('start_date', { ascending: false }).limit(300)).data ?? []) as Row[]
  const live = active.filter((m) => m.scope === 'tournament'); const kinds = [['football', t('ফুটবল', 'Football')], ['badminton', t('ব্যাডমিন্টন', 'Badminton')], ['other', t('অন্যান্য', 'Other')]] as const
  const kind = kinds.find(([k]) => k === q.sport)?.[0] ?? kinds.find(([k]) => all.some((x) => kindOf(x) === k && x.status === 'ongoing'))?.[0] ?? 'football'
  const list = all.filter((x) => kindOf(x) === kind); const now = list.filter((x) => x.status !== 'completed'); const past = [...Map.groupBy(list.filter((x) => x.status === 'completed'), (x) => x.year as number)]
  const item = (x: Row) => (
    <li key={x.id}><Link href={`/tournaments/${x.id}`} className="group grid gap-x-6 gap-y-2 py-5 sm:grid-cols-[1fr_auto] sm:items-center">
      <div><h3 className="text-2xl group-hover:text-primary">{f.pick(x)}</h3><p className="mt-1 text-muted-foreground">{f.pick(x, 'sport')}, {label('tournamentFormat', x.format, t)}{x.start_date && <>, {f.date(x.start_date)}</>}</p>
        {x.champion_bn && <p className="mt-1.5 inline-flex items-center gap-2 font-semibold text-gold"><Trophy className="size-4" aria-hidden />{t('চ্যাম্পিয়ন', 'Champions')} {f.pick(x, 'champion')}{x.runner_bn && <span className="font-normal text-muted-foreground">({t('রানার্সআপ', 'runners-up')} {f.pick(x, 'runner')})</span>}</p>}</div>
      <div className="flex items-center gap-5 text-muted-foreground">{x.team_count > 0 && <span>{t(`${f.num(x.team_count)} দল`, `${x.team_count} teams`)}</span>}{x.match_count > 0 && <span>{t(`${f.num(x.match_count)} ম্যাচ`, `${x.match_count} matches`)}</span>}<Badge tone={TONE[x.status]}>{label('tournamentStatus', x.status, t)}</Badge></div>
    </Link></li>)
  return (
    <div className="stadium min-h-[70dvh]"><div className="shell py-10">
      <PageHead title={t('টুর্নামেন্ট', 'Tournaments')}>{t('ফুটবল, ব্যাডমিন্টন ও অন্য খেলার আসর। BPL ক্রিকেটের আলাদা পাতা আছে।', 'Football, badminton and other sports. BPL cricket has its own page.')} <Link href="/bpl" className="font-semibold text-primary underline underline-offset-4">{t('BPL দেখুন', 'Go to BPL')}</Link></PageHead>
      <LiveList initial={live} only={{ scope: 'tournament' }} className="mb-8" />
      <TabLinks label={t('খেলা', 'Sport')} current={kind} tabs={kinds.map(([key, text]) => ({ key, href: `/tournaments?sport=${key}`, label: text, count: String(f.num(all.filter((x) => kindOf(x) === key).length)) }))} />
      {!list.length && <Empty title={t('এই খেলার কোনো টুর্নামেন্ট নেই', 'No tournaments in this sport')} className="rounded-lg border">{t('নতুন টুর্নামেন্ট ঘোষণা হলে এখানে দেখা যাবে।', 'New tournaments will appear here when they are announced.')}</Empty>}
      {!!now.length && <section className="mb-10"><h2 className="mb-3 text-3xl">{t('চলমান ও আসন্ন', 'Current and upcoming')}</h2><ul className="divide-y border-y">{now.map(item)}</ul></section>}
      {past.map(([year, rows]) => <section key={year} className="mb-10"><h2 className="mb-3 text-3xl text-muted-foreground">{t('আসর', 'Season')} <span className="tnum">{f.digits(year)}</span></h2><ul className="divide-y border-y">{rows.map(item)}</ul></section>)}
    </div></div>
  )
}
