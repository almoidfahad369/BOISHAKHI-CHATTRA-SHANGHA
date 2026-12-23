'use client'
import { useState, type FormEvent } from 'react'
import { resubmitApplication } from '@/actions/membership'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import type { Row } from '@/lib/utils'

export function ResubmitForm({ areas, member }: { areas: Row[]; member: Row }) {
  const { t, f } = useI18n(); const { run, pending } = useAction(); const [area, setArea] = useState<string>(areas.some((a) => a.id === member.area_id) ? member.area_id : '')
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const d = new FormData(e.currentTarget); run(() => resubmitApplication(area, String(d.get('locality') ?? ''), String(d.get('address'))), { success: t('আবেদন আবার জমা হয়েছে', 'Application resubmitted') }) }
  return (
    <form onSubmit={submit} className="mt-6 grid gap-4 border-t pt-5"><h2 className="text-xl">{t('তথ্য ঠিক করে আবার জমা দিন', 'Correct your details and resubmit')}</h2>
      <Field label={t('এলাকা', 'Area')} required>{(p) => <Select {...p} required value={area} onChange={(e) => setArea(e.target.value)}><option value="">{t('বাছাই করুন', 'Choose')}</option>{areas.map((a) => <option key={a.id} value={a.id}>{f.pick(a)}</option>)}</Select>}</Field>
      {areas.find((a) => a.id === area)?.is_other && <Field label={t('আপনার এলাকার নাম', 'Name of your locality')} required>{(p) => <Input {...p} name="locality" required defaultValue={member.custom_locality ?? ''} />}</Field>}
      <Field label={t('স্থায়ী ঠিকানা', 'Permanent address')} required>{(p) => <Textarea {...p} name="address" required defaultValue={member.full_address} />}</Field>
      <Button type="submit" loading={pending} className="justify-self-start">{t('আবার জমা দিন', 'Resubmit')}</Button>
    </form>
  )
}
