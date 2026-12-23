'use client'
import { useEffect } from 'react'
import { useI18n } from './i18n-provider'
import { Button } from './ui/button'
import { Empty } from './ui/display'

export function ErrorView({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n()
  useEffect(() => console.error(error), [error])
  return (
    <div className="grid min-h-[50dvh] place-items-center">
      <Empty title={t('পাতাটি লোড হয়নি', 'This page did not load')} action={<Button onClick={reset}>{t('আবার চেষ্টা করুন', 'Try again')}</Button>}>
        {t('ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন। সমস্যা থাকলে ক্লাব কার্যালয়ে জানান।', 'Check your connection and try again. If it keeps happening, tell the club office.')}{error.digest && ` (${error.digest})`}
      </Empty>
    </div>
  )
}
