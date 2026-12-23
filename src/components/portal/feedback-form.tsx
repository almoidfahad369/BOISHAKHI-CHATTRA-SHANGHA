'use client'
import type { FormEvent } from 'react'
import { toast } from 'sonner'
import { sendFeedback } from '@/actions/portal'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import { OPTIONS } from '@/lib/labels'

export function FeedbackForm() {
  const { t } = useI18n(); const { run, pending } = useAction()
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const form = e.currentTarget; const v = Object.fromEntries(new FormData(form)) as Record<string, string>; run(() => sendFeedback(v.kind, v.subject, v.body), { onSuccess: (no) => { form.reset(); toast.success(t(`জমা হয়েছে। ট্র্যাকিং নম্বর ${no}`, `Sent. Tracking number ${no}`)) } }) }
  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label={t('ধরন', 'Type')}>{(p) => <Select {...p} name="kind">{OPTIONS.feedbackKind.map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select>}</Field>
      <Field label={t('বিষয়', 'Subject')} required>{(p) => <Input {...p} name="subject" required minLength={3} maxLength={150} />}</Field><Field label={t('বিস্তারিত', 'Details')} required>{(p) => <Textarea {...p} name="body" required minLength={5} maxLength={3000} rows={6} />}</Field>
      <Button type="submit" loading={pending} className="justify-self-start">{t('পাঠান', 'Send')}</Button>
    </form>
  )
}
