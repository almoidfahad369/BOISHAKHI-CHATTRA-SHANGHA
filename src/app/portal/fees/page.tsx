import Link from 'next/link'
import { Badge, Empty, PageHead, Panel, Table } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { requireMember } from '@/lib/portal'
import { db } from '@/lib/supabase/server'

export default async function Fees() {
  const [{ t, f }, { member }, client] = await Promise.all([getI18n(), requireMember(), db()])
  const [{ data: fees }, { data: receipts }] = await Promise.all([client.from('member_fee_status').select('*').eq('member_id', member.id).order('due_date', { ascending: false }).limit(200), client.from('finance_ledger').select('*').eq('member_id', member.id).is('voided_at', null).order('occurred_on', { ascending: false }).limit(200)])
  return (
    <><PageHead title={t('চাঁদা ও রসিদ', 'Fees and receipts')}>{t('ক্লাব কার্যালয়ে নগদ, বিকাশ, নগদ বা রকেটে পরিশোধ করুন। পরিশোধের পরপরই রসিদ এখানে দেখা যাবে।', 'Pay at the club office by cash, bKash, Nagad or Rocket. The receipt appears here straight away.')}</PageHead>
      <div className="grid gap-5"><Panel flush title={t('চাঁদার হিসাব', 'Fee record')}>{fees?.length ? <Table caption={t('চাঁদার হিসাব', 'Fee record')} head={[t('চাঁদা', 'Fee'), t('সময়কাল', 'Period'), t('পরিমাণ', 'Amount'), t('পরিশোধ', 'Paid'), t('শেষ তারিখ', 'Due date'), t('অবস্থা', 'Status')]}>{fees.map((x) => <tr key={x.id}><td className="min-w-36 font-semibold">{f.pick(x, 'plan')}</td><td>{f.digits(x.period)}</td><td className="tnum">{f.money(x.amount)}</td><td className="tnum">{f.money(x.paid)}</td><td className="whitespace-nowrap">{f.date(x.due_date)}</td><td><Badge tone={TONE[x.status]}>{label('feeStatus', x.status, t)}</Badge></td></tr>)}</Table> : <Empty title={t('কোনো চাঁদা ধার্য হয়নি', 'No fees have been charged')} />}</Panel>
        <Panel flush title={t('রসিদ', 'Receipts')}>{receipts?.length ? <Table caption={t('রসিদ', 'Receipts')} head={[t('রসিদ নম্বর', 'Receipt'), t('তারিখ', 'Date'), t('খাত', 'For'), t('পরিমাণ', 'Amount'), '']}>{receipts.map((x) => <tr key={x.id}><td className="whitespace-nowrap font-semibold">{x.receipt_no}</td><td className="whitespace-nowrap">{f.date(x.occurred_on)}</td><td>{label('financeCategory', x.category, t)}</td><td className="tnum">{f.money(x.amount)}</td><td><Link href={`/receipt/${x.id}`} className="font-semibold text-brand hover:underline">{t('দেখুন', 'View')}</Link></td></tr>)}</Table> : <Empty title={t('এখনো কোনো রসিদ নেই', 'No receipts yet')} />}</Panel></div></>
  )
}
