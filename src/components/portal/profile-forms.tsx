'use client'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { changePassword } from '@/actions/auth'
import { requestChange, updateProfile } from '@/actions/membership'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import { OPTIONS } from '@/lib/labels'
import type { Row } from '@/lib/utils'

const read = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string> }

export function ProfileForm({ value }: { value: Row }) {
  const { t } = useI18n(); const { run, pending } = useAction()
  return (
    <form onSubmit={(e) => { const v = read(e); run(() => updateProfile(v), { success: t('প্রোফাইল সংরক্ষিত হয়েছে', 'Profile saved') }) }} className="grid gap-4 sm:grid-cols-2">
      <Field label={t('পিতার নাম', "Father's name")}>{(p) => <Input {...p} name="father_name" defaultValue={value.father_name} maxLength={80} />}</Field><Field label={t('মাতার নাম', "Mother's name")}>{(p) => <Input {...p} name="mother_name" defaultValue={value.mother_name} maxLength={80} />}</Field>
      <Field label={t('পেশা', 'Occupation')}>{(p) => <Input {...p} name="profession" defaultValue={value.profession} maxLength={80} />}</Field><Field label={t('রক্তের গ্রুপ', 'Blood group')}>{(p) => <Select {...p} name="blood_group" defaultValue={value.blood_group}><option value="">{t('জানা নেই', 'Not known')}</option>{OPTIONS.blood.map(([v]) => <option key={v}>{v}</option>)}</Select>}</Field>
      <Field label={t('ইমেইল', 'Email')} className="sm:col-span-2">{(p) => <Input {...p} name="email" type="email" defaultValue={value.email} />}</Field>
      <Button type="submit" loading={pending} className="justify-self-start">{t('সংরক্ষণ করুন', 'Save')}</Button>
    </form>
  )
}
export function RequestChangeForm({ value, areas }: { value: Row; areas: Row[] }) {
  const { t, f } = useI18n(); const { run, pending } = useAction(); const [area, setArea] = useState<string>(value.area_id)
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => {
      const { reason, ...v } = read(e); const changes = Object.fromEntries(Object.entries(v).filter(([k, x]) => x.trim() !== String(value[k] ?? '')))
      if (!Object.keys(changes).length) { toast.error(t('কোনো তথ্য বদলানো হয়নি।', 'Nothing was changed.')); return }
      run(() => requestChange(changes, reason), { success: t('অনুরোধ পাঠানো হয়েছে', 'Request sent') })
    }}>
      <Field label={t('নাম (বাংলা)', 'Name (Bengali)')}>{(p) => <Input {...p} name="full_name_bn" required minLength={2} defaultValue={value.full_name_bn} />}</Field><Field label={t('নাম (ইংরেজি)', 'Name (English)')}>{(p) => <Input {...p} name="full_name_en" required minLength={2} defaultValue={value.full_name_en} />}</Field>
      <Field label={t('জন্ম তারিখ', 'Date of birth')}>{(p) => <Input {...p} name="dob" type="date" required defaultValue={value.dob} />}</Field><Field label={t('মোবাইল', 'Mobile')}>{(p) => <Input {...p} name="mobile" inputMode="tel" required pattern="(\+?88)?01[3-9][0-9 \-]{8,10}" defaultValue={value.mobile} />}</Field>
      <Field label={t('এলাকা', 'Area')}>{(p) => <Select {...p} name="area_id" value={area} onChange={(e) => setArea(e.target.value)}>{areas.map((a) => <option key={a.id} value={a.id}>{f.pick(a)}</option>)}</Select>}</Field>
      <Field label={t('সদস্যপদের ধরন', 'Membership type')}>{(p) => <Select {...p} name="membership_type" defaultValue={value.membership_type}>{OPTIONS.membershipType.map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select>}</Field>
      {areas.find((a) => a.id === area)?.is_other && <Field label={t('আপনার এলাকার নাম', 'Name of your locality')} className="sm:col-span-2">{(p) => <Input {...p} name="custom_locality" required defaultValue={value.custom_locality} />}</Field>}
      <Field label={t('স্থায়ী ঠিকানা', 'Permanent address')} className="sm:col-span-2">{(p) => <Textarea {...p} name="full_address" required minLength={5} rows={2} defaultValue={value.full_address} />}</Field>
      <Field label={t('পরিবর্তনের কারণ', 'Reason for the change')} required className="sm:col-span-2">{(p) => <Input {...p} name="reason" required minLength={3} />}</Field>
      <Button type="submit" loading={pending} className="justify-self-start">{t('অনুমোদনের জন্য পাঠান', 'Send for approval')}</Button>
    </form>
  )
}
export function PasswordForm() {
  const { t } = useI18n(); const { run, pending } = useAction()
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { const form = e.currentTarget; const v = read(e); if (v.a !== v.b) { toast.error(t('দুই ঘরের পাসওয়ার্ড এক নয়।', 'The two passwords do not match.')); return } run(() => changePassword(v.a), { success: t('পাসওয়ার্ড বদলানো হয়েছে', 'Password changed'), onSuccess: () => form.reset() }) }}>
      <Field label={t('নতুন পাসওয়ার্ড', 'New password')} hint={t('কমপক্ষে ৮ অক্ষর', 'At least 8 characters')}>{(p) => <Input {...p} name="a" type="password" required minLength={8} autoComplete="new-password" />}</Field><Field label={t('আবার লিখুন', 'Repeat it')}>{(p) => <Input {...p} name="b" type="password" required minLength={8} autoComplete="new-password" />}</Field>
      <Button type="submit" loading={pending} className="justify-self-start">{t('পাসওয়ার্ড বদলান', 'Change password')}</Button>
    </form>
  )
}
