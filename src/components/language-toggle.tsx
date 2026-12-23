'use client'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { setLocale } from '@/actions/auth'
import { cn } from '@/lib/utils'
import { useI18n } from './i18n-provider'

export function LanguageToggle({ className }: { className?: string }) {
  const { locale } = useI18n()
  const router = useRouter()
  const [pending, start] = useTransition()
  const other = locale === 'bn' ? 'en' : 'bn'
  return (
    <button type="button" lang={other} disabled={pending} onClick={() => start(async () => { await setLocale(other); router.refresh() })}
      className={cn('min-h-11 rounded-md px-3 font-medium hover:bg-current/10', className)}>
      {other === 'en' ? 'English' : 'বাংলা'}
    </button>
  )
}
