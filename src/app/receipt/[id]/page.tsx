import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { PrintButton } from '@/components/print-button'
import { getAccess } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { label } from '@/lib/labels'
import { db } from '@/lib/supabase/server'

export const metadata: Metadata = { robots: { index: false } }
/** Row level security decides who can open a receipt: the member it belongs to, or finance staff. */
export default async function Receipt({ params }: { params: Promise<{ id: string }> }) {
  const [{ t, f }, access, client] = await Promise.all([getI18n(), getAccess(), db()])
  if (!access) redirect('/login')
  const { id } = await params
  const [{ data: r }, { data: club }] = await Promise.all([client.from('finance_ledger').select('*').eq('id', id).maybeSingle(), client.from('club_profile').select('*').maybeSingle()])
  if (!r) notFound()
  const { data: fee } = r.member_fee_id ? await client.from('member_fee_status').select('*').eq('id', r.member_fee_id).maybeSingle() : { data: null }
  const rows = [[r.kind === 'income' ? t('প্রাপ্তি', 'Received from') : t('প্রদান', 'Paid to'), f.pick(r, 'party') || '—'], ...(r.membership_id ? [[t('সদস্য নম্বর', 'Membership ID'), r.membership_id]] : []), [t('খাত', 'For'), `${label('financeCategory', r.category, t)}${fee ? `, ${f.pick(fee, 'plan')} (${f.digits(fee.period)})` : ''}`], [t('মাধ্যম', 'Method'), `${label('payMethod', r.method, t)}${r.reference ? `, ${r.reference}` : ''}`], ...(r.description ? [[t('বিবরণ', 'Details'), r.description]] : [])]
  return (
    <main className="shell max-w-2xl py-8"><div className="no-print mb-5 flex justify-end"><PrintButton /></div>
      <article className="relative rounded-lg border-2 border-brand p-6 sm:p-9">
        <header className="flex items-center gap-4 border-b pb-5"><img src="/images/logo.png" alt="" width={76} height={76} /><div className="flex-1"><p className="font-display text-2xl font-extrabold leading-tight">{f.pick(club)}</p><p className="text-muted-foreground">{f.pick(club, 'address')}</p></div></header>
        <div className="flex flex-wrap items-end justify-between gap-3 py-5"><h1 className="text-3xl">{r.kind === 'income' ? t('টাকা প্রাপ্তির রসিদ', 'Money receipt') : t('খরচের ভাউচার', 'Payment voucher')}</h1><p className="text-right"><span className="tnum block text-xl font-bold">{r.receipt_no}</span>{f.date(r.occurred_on)}</p></div>
        <dl className="divide-y border-y">{rows.map(([k, v]) => <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 py-2.5"><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
        <p className="mt-6 flex items-baseline justify-between rounded-md bg-muted px-5 py-4"><span className="text-lg">{t('মোট', 'Total')}</span><strong className="tnum text-4xl">{f.money(r.amount)}</strong></p>
        <div className="mt-16 flex justify-between gap-8 text-center text-muted-foreground"><p className="w-44 border-t pt-2">{r.kind === 'income' ? t('প্রদানকারীর স্বাক্ষর', 'Payer') : t('গ্রহীতার স্বাক্ষর', 'Recipient')}</p><p className="w-44 border-t pt-2">{t('কোষাধ্যক্ষের স্বাক্ষর', 'Treasurer')}</p></div>
        {r.voided_at && <p className="mt-6 rounded-md border-2 border-[#d90429] px-4 py-2 text-center font-bold text-[#d90429]">{t('বাতিল', 'VOID')}, {r.void_reason}</p>}
      </article></main>
  )
}
