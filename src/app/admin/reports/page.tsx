import { BarList, GrowthChart, MoneyChart } from '@/components/admin/charts'
import { PrintButton } from '@/components/print-button'
import { Button } from '@/components/ui/button'
import { Empty, PageHead, Panel, Stat, Table } from '@/components/ui/display'
import { TabLinks } from '@/components/ui/tabs'
import { requirePage } from '@/lib/auth'
import { todayInDhaka } from '@/lib/i18n'
import { getI18n } from '@/lib/i18n-server'
import { label } from '@/lib/labels'
import { db } from '@/lib/supabase/server'

export default async function Reports({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  await requirePage('reports.view')
  const [{ t, f }, client, q] = await Promise.all([getI18n(), db(), searchParams])
  const read = async (view: string, order: string) => (await client.from(view).select('*').order(order)).data ?? []
  const [growth, areas, months, categories, tours, attendance] = await Promise.all([read('report_member_growth', 'month'), read('report_area_distribution', 'sort_order'), read('report_finance_monthly', 'month'), read('report_finance_category', 'year'), read('report_tournaments', 'year'), read('report_attendance', 'membership_id')])
  const years = [...new Set([todayInDhaka().slice(0, 4), ...months.map((m) => m.month.slice(0, 4)), ...tours.map((x) => String(x.year))])].sort().reverse()
  const year = years.includes(q.year ?? '') ? q.year! : todayInDhaka().slice(0, 4)
  const own = months.filter((m) => m.month.startsWith(year)); const income = own.reduce((s, x) => s + Number(x.income), 0); const expense = own.reduce((s, x) => s + Number(x.expense), 0)
  const cats = (kind: string) => categories.filter((c) => String(c.year) === year && c.kind === kind).sort((a, b) => b.amount - a.amount).map((c) => ({ label: label('financeCategory', c.category, t), value: Number(c.amount) }))
  const yearTours = tours.filter((x) => String(x.year) === year); const joined = growth.filter((g) => g.month.startsWith(year)).reduce((s, g) => s + g.joined, 0); const nothing = <p className="text-muted-foreground">{t('তথ্য নেই', 'No data')}</p>
  return (
    <>
      <PageHead title={t('রিপোর্ট', 'Reports')} action={<div className="no-print flex gap-2"><Button asChild variant="outline"><a href="/api/export/finance" download>{t('হিসাব CSV', 'Finance CSV')}</a></Button><PrintButton /></div>} />
      <TabLinks label={t('সাল', 'Year')} current={year} tabs={years.map((y) => ({ key: y, href: `/admin/reports?year=${y}`, label: f.digits(y) }))} />
      <dl className="mb-5 grid grid-cols-2 gap-5 rounded-lg border bg-card p-5 lg:grid-cols-4"><Stat label={t('মোট সদস্য', 'Members')} value={f.num(growth.at(-1)?.total ?? 0)} note={t(`এ বছর নতুন ${f.num(joined)}`, `${joined} new this year`)} /><Stat label={t('আয়', 'Income')} value={f.money(income)} /><Stat label={t('ব্যয়', 'Expense')} value={f.money(expense)} /><Stat label={t('উদ্বৃত্ত', 'Balance')} value={f.money(income - expense)} /></dl>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title={t('সদস্য বৃদ্ধি', 'Member growth')}>{growth.length ? <GrowthChart data={growth} /> : nothing}</Panel>
        <Panel title={t('এলাকা অনুযায়ী সদস্য', 'Members by area')}><BarList rows={areas.filter((a) => a.members > 0).sort((a, b) => b.members - a.members).map((a) => ({ label: f.pick(a), value: a.members, note: a.players ? t(`(খেলোয়াড় ${f.num(a.players)})`, `(${a.players} players)`) : undefined }))} /></Panel>
        <Panel title={t('মাসিক আয়-ব্যয়', 'Monthly income and expense')} className="xl:col-span-2">{own.length ? <MoneyChart data={own} /> : <Empty title={t('এ বছরের লেনদেন নেই', 'No transactions this year')} />}</Panel>
        <Panel title={t('আয়ের খাত', 'Income by category')}>{cats('income').length ? <BarList money rows={cats('income')} /> : nothing}</Panel><Panel title={t('ব্যয়ের খাত', 'Expense by category')}>{cats('expense').length ? <BarList money color="#d90429" rows={cats('expense')} /> : nothing}</Panel>
        <Panel flush title={t('টুর্নামেন্ট বিশ্লেষণ', 'Tournament analytics')} className="xl:col-span-2">{yearTours.length ? <Table caption={t('টুর্নামেন্ট বিশ্লেষণ', 'Tournament analytics')} className="tnum" head={[t('টুর্নামেন্ট', 'Tournament'), t('দল', 'Teams'), t('খেলোয়াড়', 'Players'), t('ম্যাচ', 'Matches'), t('আয়', 'Income'), t('ব্যয়', 'Expense')]}>{yearTours.map((x) => <tr key={x.id}><td className="min-w-48 font-semibold">{f.pick(x)}</td><td>{f.num(x.teams)}</td><td>{f.num(x.players)}</td><td>{f.num(x.completed)}/{f.num(x.matches)}</td><td>{f.money(x.income)}</td><td>{f.money(x.expense)}</td></tr>)}</Table> : <Empty title={t('এ বছর টুর্নামেন্ট নেই', 'No tournaments this year')} />}</Panel>
        {!!attendance.length && <Panel title={t('সভায় উপস্থিতির হার (%)', 'Attendance rate (%)')} className="xl:col-span-2"><div className="max-w-2xl"><BarList rows={attendance.map((a) => ({ label: f.pick(a, 'full_name'), value: Math.round((a.attended * 100) / a.marked), note: `(${f.num(a.attended)}/${f.num(a.marked)})` })).sort((a, b) => b.value - a.value).slice(0, 15)} /></div></Panel>}
      </div>
    </>
  )
}
