'use client'
import { usePathname, useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { useI18n } from '@/components/i18n-provider'
import { TabLinks } from '@/components/ui/tabs'
import { SEASON_COOKIE } from '@/lib/bpl/access'
import { nameOf } from '@/lib/bpl/text'
import type { Row } from '@/lib/utils'

export function BplTabs({ tabs }: { tabs: { href: string; key: string; label: string; count?: string }[] }) {
  const { t } = useI18n(); const path = usePathname()
  const current = [...tabs].sort((a, b) => b.href.length - a.href.length).find((x) => path === x.href || path.startsWith(`${x.href}/`))?.key ?? ''
  return <TabLinks tabs={tabs} current={current} label={t('BPL মেনু', 'BPL menu')} />
}
export function SeasonPicker({ seasons, current }: { seasons: Row[]; current: string }) {
  const { t, f } = useI18n(); const router = useRouter(); const [pending, start] = useTransition()
  return (
    <label className="flex items-center gap-2 text-white"><span>{t('সিজন', 'Season')}</span>
      <select value={current} disabled={pending} className="min-h-10 max-w-72 rounded-md border border-white/40 bg-[var(--bpl-night)] px-2 font-semibold" onChange={(e) => { document.cookie = `${SEASON_COOKIE}=${e.target.value}; path=/; max-age=31536000; samesite=lax`; start(() => router.refresh()) }}>
        {seasons.map((s) => <option key={s.id} value={s.id}>{nameOf(s, f)}{s.is_active ? t(' (সক্রিয়)', ' (active)') : s.archived_at ? t(' (আর্কাইভ)', ' (archived)') : ''}</option>)}
      </select>
    </label>
  )
}
