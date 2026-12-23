'use client'
import { sendQueued } from '@/actions/messages'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { useAction } from '@/components/use-action'

export function SendQueued() {
  const { t } = useI18n(); const { run, pending } = useAction()
  return <Button loading={pending} onClick={() => run(sendQueued, { success: t('পাঠানোর চেষ্টা শেষ হয়েছে', 'Delivery attempted') })}>{t('জমা বার্তা পাঠান', 'Send queued')}</Button>
}
