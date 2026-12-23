import { Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/form'
import { getI18n } from '@/lib/i18n-server'

/** A plain GET form: works without JavaScript and keeps the filters in the address bar. */
export async function SearchForm({ q, children, placeholder }: { q?: string; children?: ReactNode; placeholder?: string }) {
  const { t } = await getI18n()
  return <form className="mb-4 flex flex-wrap gap-2"><Input type="search" name="q" defaultValue={q} aria-label={t('খুঁজুন', 'Search')} placeholder={placeholder ?? t('খুঁজুন', 'Search')} className="min-w-48 flex-1 sm:max-w-sm" />{children}<Button type="submit" variant="outline"><Search aria-hidden />{t('খুঁজুন', 'Search')}</Button></form>
}
