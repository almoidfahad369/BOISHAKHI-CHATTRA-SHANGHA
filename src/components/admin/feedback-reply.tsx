'use client'
import { respondFeedback } from '@/actions/admin'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Field, Select, Textarea } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import { OPTIONS } from '@/lib/labels'

export function FeedbackReply({ id, status, response }: { id: string; status: string; response: string }) {
  const { t } = useI18n(); const { run, pending } = useAction()
  return (
    <form className="grid gap-3 border-t pt-4 md:grid-cols-[1fr_12rem_auto] md:items-end" onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget); run(() => respondFeedback(id, String(v.get('status')), String(v.get('response'))), { success: t('সদস্যকে জানানো হয়েছে', 'The member has been notified') }) }}>
      <Field label={t('উত্তর', 'Reply')}>{(p) => <Textarea {...p} name="response" defaultValue={response} rows={2} />}</Field>
      <Field label={t('অবস্থা', 'Status')}>{(p) => <Select {...p} name="status" defaultValue={status === 'open' ? 'in_review' : status}>{OPTIONS.feedbackStatus.map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select>}</Field>
      <Button type="submit" loading={pending}>{t('পাঠান', 'Send')}</Button>
    </form>
  )
}
