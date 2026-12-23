import Link from 'next/link'
import { FeeActions, GenerateFees, TransactionButton, VoidButton } from '@/components/admin/finance-forms'
import { RecordManager } from '@/components/admin/record-manager'
import { SearchForm } from '@/components/admin/search-form'
import { Button } from '@/components/ui/button'
import { Badge, Empty, PageHead, Panel, Stat, Table } from '@/components/ui/display'
import { Select } from '@/components/ui/form'
import { Pager } from '@/components/ui/pager'
import { TabLinks } from '@/components/ui/tabs'
import { loadChoices, loadRecords } from '@/lib/admin-data'
import { requirePage } from '@/lib/auth'
import { todayInDhaka } from '@/lib/i18n'
import { getI18n } from '@/lib/i18n-server'
import { OPTIONS, TONE, label } from '@/lib/labels'
import { db } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'

const SIZE = 30

export default async function Finance({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePage('finance.manage')
  const [{ t, f }, client, q] = await Promise.all([getI18n(), db(), searchParams])
  const tab = ['fees', 'plans'].includes(q.tab ?? '') ? q.tab! : 'ledger'
  const page = Math.max(1, Number(q.page) || 1)
  const year = todayInDhaka().slice(0, 4)
  const [{ data: months }, { data: sponsors }, { data: tours }, { data: plans }, choices] = await Promise.all([
    client.from('report_finance_monthly').select('*').gte('month', year), client.from('sponsors').select('id, name').eq('is_active', true).order('name'),
    client.from('tournaments').select('id, name_bn, name_en').order('year', { ascending: false }).limit(60), client.from('fee_plans').select('*').eq('is_active', true), loadChoices(['members'], f, t),
  ])
  const sum = (k: string) => (months ?? []).reduce((s, x) => s + Number(x[k]), 0)
  const term = (q.q ?? '').replace(/[%,()*\\"]/g, ' ').trim()
  let rows: Row[] = []; let total = 0
  if (tab === 'ledger') {
    let x = client.from('finance_ledger').select('*', { count: 'exact' })
    if (term) x = x.or(['receipt_no', 'party_bn', 'party_en', 'description'].map((c) => `${c}.ilike.%${term}%`).join(','))
    if (['income', 'expense'].includes(q.kind ?? '')) x = x.eq('kind', q.kind!)
    const r = await x.order('occurred_on', { ascending: false }).order('receipt_no', { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1)
    rows = r.data ?? []; total = r.count ?? 0
  }
  if (tab === 'fees') {
    let x = client.from('member_fee_status').select('*', { count: 'exact' })
    if (term) x = x.or(['full_name_bn', 'full_name_en', 'membership_id', 'mobile', 'period'].map((c) => `${c}.ilike.%${term}%`).join(','))
    const s = q.status ?? 'unpaid'
    if (s === 'unpaid') x = x.in('status', ['due', 'partial', 'overdue'])
    else if (s !== 'all') x = x.eq('status', s)
    const r = await x.order('due_date').order('membership_id').range((page - 1) * SIZE, page * SIZE - 1)
    rows = r.data ?? []; total = r.count ?? 0
  }
  const base = `/admin/finance?${new URLSearchParams(Object.entries({ tab, q: q.q, kind: q.kind, status: q.status }).filter((x): x is [string, string] => !!x[1]))}`
  const lists = { members: choices.members ?? [], sponsors: sponsors ?? [], tournaments: (tours ?? []).map((x) => ({ id: x.id, name: f.pick(x) })) }
  return (
    <>
      <PageHead title={t('আয়-ব্যয় ও চাঁদা', 'Finance and fees')} action={<div className="flex flex-wrap gap-2"><TransactionButton kind="income" {...lists} /><TransactionButton kind="expense" {...lists} /></div>} />
      <dl className="mb-5 grid grid-cols-2 gap-5 rounded-lg border bg-card p-5 md:grid-cols-3"><Stat label={t(`${f.digits(year)} সালের আয়`, `Income in ${year}`)} value={f.money(sum('income'))} /><Stat label={t('ব্যয়', 'Expense')} value={f.money(sum('expense'))} /><Stat label={t('উদ্বৃত্ত', 'Balance')} value={f.money(sum('income') - sum('expense'))} /></dl>
      <TabLinks label={t('হিসাব', 'Finance')} current={tab} tabs={[{ key: 'ledger', href: '/admin/finance', label: t('লেনদেন', 'Transactions') }, { key: 'fees', href: '/admin/finance?tab=fees', label: t('সদস্য চাঁদা', 'Member fees') }, { key: 'plans', href: '/admin/finance?tab=plans', label: t('চাঁদার ধরন', 'Fee plans') }]} />
      {tab === 'ledger' && (
        <>
          <SearchForm q={q.q} placeholder={t('রসিদ নম্বর বা নাম', 'Receipt number or name')}><Select name="kind" defaultValue={q.kind ?? ''} aria-label={t('ধরন', 'Type')} className="w-36"><option value="">{t('সব', 'All')}</option><option value="income">{t('আয়', 'Income')}</option><option value="expense">{t('ব্যয়', 'Expense')}</option></Select><Button asChild variant="outline" className="sm:order-last"><a href="/api/export/finance" download>CSV</a></Button></SearchForm>
          <Panel flush>{rows.length ? <Table caption={t('লেনদেন', 'Transactions')} head={[t('তারিখ', 'Date'), t('রসিদ', 'Receipt'), t('নাম / বিবরণ', 'Name / details'), t('খাত', 'Category'), t('পরিমাণ', 'Amount'), '']}>
            {rows.map((x) => <tr key={x.id} className={x.voided_at ? 'text-muted-foreground line-through' : ''}><td className="whitespace-nowrap">{f.date(x.occurred_on)}</td><td className="whitespace-nowrap"><Link href={`/receipt/${x.id}`} className="font-semibold text-brand hover:underline">{x.receipt_no}</Link></td><td className="min-w-44">{f.pick(x, 'party') || x.description || '—'}{f.pick(x, 'party') && x.description && <span className="block text-[0.95rem] text-muted-foreground">{x.description}</span>}</td><td className="whitespace-nowrap">{label('financeCategory', x.category, t)}</td><td className={`tnum whitespace-nowrap font-bold ${x.kind === 'income' ? 'text-brand' : 'text-red'}`}>{x.kind === 'income' ? '+' : '−'}{f.money(x.amount)}</td><td>{!x.voided_at && <VoidButton id={x.id} no={x.receipt_no} />}</td></tr>)}
          </Table> : <Empty title={t('কোনো লেনদেন নেই', 'No transactions')} />}</Panel>
        </>
      )}
      {tab === 'fees' && (
        <>
          <SearchForm q={q.q} placeholder={t('সদস্যের নাম বা নম্বর', 'Member name or ID')}><input type="hidden" name="tab" value="fees" /><Select name="status" defaultValue={q.status ?? 'unpaid'} aria-label={t('অবস্থা', 'Status')} className="w-40"><option value="unpaid">{t('সব বকেয়া', 'All unpaid')}</option><option value="all">{t('সব', 'All')}</option>{OPTIONS.feeStatus.map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select></SearchForm>
          <Panel flush title={t('চাঁদার তালিকা', 'Fee list')} action={<GenerateFees plans={(plans ?? []).map((x) => ({ id: x.id, name: `${f.pick(x)}, ${f.money(x.amount)}`, frequency: x.frequency }))} today={todayInDhaka()} />}>
            {rows.length ? <Table caption={t('চাঁদার তালিকা', 'Fee list')} head={[t('সদস্য', 'Member'), t('চাঁদা', 'Fee'), t('পরিমাণ', 'Amount'), t('পরিশোধ', 'Paid'), t('অবস্থা', 'Status'), '']}>
              {rows.map((x) => <tr key={x.id}><td className="min-w-40"><span className="font-semibold">{f.pick(x, 'full_name')}</span><span className="tnum block text-[0.95rem] text-muted-foreground">{x.membership_id}</span></td><td className="min-w-32">{f.pick(x, 'plan')}<span className="block text-[0.95rem] text-muted-foreground">{f.digits(x.period)}</span></td><td className="tnum">{f.money(x.amount)}</td><td className="tnum">{f.money(x.paid)}</td><td><Badge tone={TONE[x.status]}>{label('feeStatus', x.status, t)}</Badge></td><td><FeeActions fee={{ id: x.id, name: f.pick(x, 'full_name'), left: Number(x.amount) - Number(x.paid), status: x.status, paid: Number(x.paid) }} /></td></tr>)}
            </Table> : <Empty title={t('এই তালিকায় কিছু নেই', 'Nothing in this list')}>{t('মাসের শুরুতে “চাঁদা ধার্য করুন” চাপলে সব সদস্যের চাঁদা একসাথে তৈরি হবে।', 'Use “Charge fees” at the start of the month to create fees for every member.')}</Empty>}
          </Panel>
        </>
      )}
      {tab === 'plans' ? <RecordManager resource="fee-plans" rows={(await loadRecords('fee-plans', { size: 100 })).rows} choices={{}} /> : <Pager page={page} size={SIZE} total={total} base={base} />}
    </>
  )
}
