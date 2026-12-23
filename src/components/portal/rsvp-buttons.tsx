'use client'
import { setRsvp } from '@/actions/portal'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { useAction } from '@/components/use-action'
import { OPTIONS } from '@/lib/labels'

export function RsvpButtons({ event, current }: { event: string; current: string | null }) {
  const { t } = useI18n(); const { run, pending } = useAction()
  return <div role="group" aria-label={t('উপস্থিতি জানান', 'Your answer')} className="flex gap-2">{OPTIONS.rsvp.map(([v, bn, en]) => <Button key={v} size="sm" variant={current === v ? 'primary' : 'outline'} aria-pressed={current === v} disabled={pending} onClick={() => run(() => setRsvp(event, v), { success: t('উত্তর সংরক্ষিত হয়েছে', 'Answer saved') })}>{t(bn, en)}</Button>)}</div>
}
