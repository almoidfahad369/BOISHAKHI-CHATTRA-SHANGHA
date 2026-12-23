'use client'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { Minus, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { generateFees, recordTransaction, voidTransaction, waiveFee } from '@/actions/admin'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import type { Choice } from '@/lib/admin-data'
import { todayInDhaka } from '@/lib/i18n'
import { OPTIONS } from '@/lib/labels'
import type { Row } from '@/lib/utils'

const read = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string> }
const useReceipt = () => {
  const { t } = useI18n()
  return (r?: { id: string; receipt_no: string }) => r && toast.success(<span>{t('সংরক্ষণ হয়েছে', 'Saved')} <Link href={`/receipt/${r.id}`} className="font-semibold underline">{r.receipt_no}</Link></span>, { duration: 10_000 })
}
function Pay() {
  const { t } = useI18n()
  return <><Field label={t('মাধ্যম', 'Method')}>{(p) => <Select {...p} name="method">{OPTIONS.payMethod.map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select>}</Field><Field label={t('ট্রানজেকশন আইডি / চেক', 'Transaction ID / cheque')}>{(p) => <Input {...p} name="reference" maxLength={80} />}</Field></>
}

export function TransactionButton({ kind, members, sponsors, tournaments }: { kind: 'income' | 'expense'; members: Choice[]; sponsors: Row[]; tournaments: { id: string; name: string }[] }) {
  const { t } = useI18n(); const { run, pending } = useAction(); const receipt = useReceipt()
  const income = kind === 'income'; const list = income ? OPTIONS.incomeCategory : OPTIONS.expenseCategory
  const [open, setOpen] = useState(false); const [member, setMember] = useState(''); const [category, setCategory] = useState<string>(list[0][0])
  return (
    <Dialog open={open} onOpenChange={setOpen} title={income ? t('আয় লিখুন', 'Record income') : t('ব্যয় লিখুন', 'Record expense')} trigger={<Button variant={income ? 'primary' : 'outline'}>{income ? <Plus aria-hidden /> : <Minus aria-hidden />}{income ? t('আয়', 'Income') : t('ব্যয়', 'Expense')}</Button>}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { const v = read(e); run(() => recordTransaction({ ...v, kind, member_id: category === 'sponsorship' ? '' : member }), { onSuccess: (r) => { setOpen(false); setMember(''); receipt(r) } }) }}>
        <Field label={t('খাত', 'Category')}>{(p) => <Select {...p} name="category" value={category} onChange={(e) => setCategory(e.target.value)}>{list.map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select>}</Field>
        <Field label={t('পরিমাণ (৳)', 'Amount (BDT)')} required>{(p) => <Input {...p} name="amount" type="number" min={1} step="0.01" required inputMode="decimal" />}</Field>
        {category === 'sponsorship'
          ? <Field label={t('স্পনসর', 'Sponsor')} required className="sm:col-span-2" hint={!sponsors.length && t('আগে “স্পনসর” পাতায় প্রতিষ্ঠান যোগ করুন।', 'Add the organisation on the Sponsors page first.')}>{(p) => <Select {...p} name="sponsor_id" required><option value="">{t('বাছাই করুন', 'Choose')}</option>{sponsors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>}</Field>
          : <><Field label={income ? t('কার কাছ থেকে', 'Received from') : t('কাকে দেওয়া হলো', 'Paid to')} className={income ? '' : 'sm:col-span-2'}>{(p) => <Input {...p} name="party_name" maxLength={120} required={!member} />}</Field>{income && <Field label={t('অথবা সদস্য', 'Or a member')}>{(p) => <Combobox id={p.id} options={members} value={member} onChange={setMember} />}</Field>}</>}
        <Pay />
        <Field label={t('তারিখ', 'Date')}>{(p) => <Input {...p} name="occurred_on" type="date" defaultValue={todayInDhaka()} max={todayInDhaka()} required />}</Field>
        <Field label={t('টুর্নামেন্ট (থাকলে)', 'Tournament (if any)')}>{(p) => <Select {...p} name="tournament_id"><option value="">{t('সাধারণ হিসাব', 'General')}</option>{tournaments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
        <Field label={t('বিবরণ', 'Details')} className="sm:col-span-2">{(p) => <Input {...p} name="description" maxLength={250} />}</Field>
        <Button type="submit" loading={pending} className="sm:col-span-2">{t('সংরক্ষণ ও রসিদ তৈরি', 'Save and create receipt')}</Button>
      </form>
    </Dialog>
  )
}

export function VoidButton({ id, no }: { id: string; no: string }) {
  const { t } = useI18n(); const { run, pending } = useAction(); const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen} title={t('লেনদেন বাতিল', 'Void transaction')} description={t(`${no} হিসাব থেকে বাদ যাবে, তবে রেকর্ড থেকে যাবে।`, `${no} leaves the totals but stays on record.`)} trigger={<Button size="sm" variant="outline">{t('বাতিল', 'Void')}</Button>}>
      <form className="grid gap-4" onSubmit={(e) => { const v = read(e); run(() => voidTransaction(id, v.reason), { success: t('বাতিল হয়েছে', 'Voided'), onSuccess: () => setOpen(false) }) }}><Field label={t('কারণ', 'Reason')} required>{(p) => <Input {...p} name="reason" required minLength={5} />}</Field><Button type="submit" variant="danger" loading={pending}>{t('বাতিল নিশ্চিত করুন', 'Confirm void')}</Button></form>
    </Dialog>
  )
}

export function GenerateFees({ plans, today }: { plans: { id: string; name: string; frequency: string }[]; today: string }) {
  const { t, f } = useI18n(); const { run, pending } = useAction(); const [open, setOpen] = useState(false); const [plan, setPlan] = useState(plans[0]?.id ?? '')
  const monthly = plans.find((p) => p.id === plan)?.frequency === 'monthly'
  return (
    <Dialog open={open} onOpenChange={setOpen} title={t('চাঁদা ধার্য করুন', 'Charge fees')} description={t('সব সক্রিয় সদস্যের নামে চাঁদা তৈরি হবে। একই সময়কালের চাঁদা দুবার হবে না।', 'Creates the fee for every active member. The same period is never charged twice.')} trigger={<Button size="sm">{t('চাঁদা ধার্য করুন', 'Charge fees')}</Button>}>
      {plans.length ? (
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { const v = read(e); run(() => generateFees(plan, v.period, v.due), { onSuccess: (n) => { setOpen(false); toast.success(t(`${f.num(n ?? 0)} জনের চাঁদা তৈরি হয়েছে`, `Charged ${n ?? 0} members`)) } }) }}>
          <Field label={t('চাঁদার ধরন', 'Fee plan')} className="sm:col-span-2">{(p) => <Select {...p} value={plan} onChange={(e) => setPlan(e.target.value)}>{plans.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
          <Field label={t('সময়কাল', 'Period')}>{(p) => <Input {...p} key={plan} name="period" required maxLength={20} defaultValue={monthly ? today.slice(0, 7) : today.slice(0, 4)} />}</Field>
          <Field label={t('শেষ তারিখ', 'Due date')}>{(p) => <Input {...p} name="due" type="date" required defaultValue={today} />}</Field>
          <Button type="submit" loading={pending} className="sm:col-span-2">{t('চাঁদা তৈরি করুন', 'Create fees')}</Button>
        </form>
      ) : <p>{t('আগে “চাঁদার ধরন” ট্যাবে একটি চাঁদা যোগ করুন।', 'Add a plan on the Fee plans tab first.')}</p>}
    </Dialog>
  )
}

export function FeeActions({ fee }: { fee: { id: string; name: string; left: number; status: string; paid: number } }) {
  const { t, f } = useI18n(); const { run, pending } = useAction(); const receipt = useReceipt(); const [open, setOpen] = useState(false)
  if (fee.status === 'paid') return null
  if (fee.status === 'waived') return <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => waiveFee(fee.id, false))}>{t('মওকুফ তুলে নিন', 'Undo waiver')}</Button>
  return (
    <div className="flex justify-end gap-2">
      <Dialog open={open} onOpenChange={setOpen} title={t('চাঁদা গ্রহণ', 'Collect fee')} description={`${fee.name}, ${t('বাকি', 'due')} ${f.money(fee.left)}`} trigger={<Button size="sm">{t('গ্রহণ', 'Collect')}</Button>}>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { const v = read(e); run(() => recordTransaction({ ...v, kind: 'income', category: 'member_fee', member_fee_id: fee.id }), { onSuccess: (r) => { setOpen(false); receipt(r) } }) }}>
          <Field label={t('পরিমাণ (৳)', 'Amount (BDT)')} required>{(p) => <Input {...p} name="amount" type="number" min={1} max={fee.left} step="0.01" defaultValue={fee.left} required inputMode="decimal" />}</Field>
          <Field label={t('তারিখ', 'Date')}>{(p) => <Input {...p} name="occurred_on" type="date" defaultValue={todayInDhaka()} max={todayInDhaka()} required />}</Field>
          <Pay /><Button type="submit" loading={pending} className="sm:col-span-2">{t('গ্রহণ ও রসিদ তৈরি', 'Collect and create receipt')}</Button>
        </form>
      </Dialog>
      {fee.paid === 0 && <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => waiveFee(fee.id, true), { success: t('মওকুফ করা হয়েছে', 'Waived') })}>{t('মওকুফ', 'Waive')}</Button>}
    </div>
  )
}
