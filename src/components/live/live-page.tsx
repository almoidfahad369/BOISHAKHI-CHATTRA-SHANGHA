'use client'
import { useSyncExternalStore, type ReactNode } from 'react'
import { Tabs } from 'radix-ui'
import { CloudOff } from 'lucide-react'
import { useI18n } from '@/components/i18n-provider'
import type { LiveView } from '@/lib/live/view'
import { cn } from '@/lib/utils'
import { Board, CricketNow } from './board'
import { Cards, Commentary, Momentum, Squads } from './details'
import { Share } from './share'
import { isOn } from './text'
import { useLive } from './use-live'

const THEMES = ['dark', 'light', 'contrast'] as const
type Theme = (typeof THEMES)[number]
const KEY = 'live-theme'; const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
const read = (): Theme => { try { const v = localStorage.getItem(KEY) as Theme; return THEMES.includes(v) ? v : 'dark' } catch { return 'dark' } }
const save = (v: Theme) => { try { localStorage.setItem(KEY, v) } catch { /* Private windows refuse storage; the choice then lasts until reload. */ } listeners.forEach((fn) => fn()) }
export const themeClass = (theme: Theme) => ({ dark: 'stadium', light: 'bg-background text-foreground', contrast: 'contrast' })[theme]

export function LivePage({ initial, fixtures }: { initial: LiveView; fixtures?: ReactNode }) {
  const { t } = useI18n(); const { m, failed } = useLive(initial); const theme = useSyncExternalStore(subscribe, read, (): Theme => 'dark'); const cricket = m.engine === 'cricket'
  const tabs: [string, string, ReactNode][] = [
    ['now', isOn(m) ? t('এখন', 'Now') : t('সারাংশ', 'Summary'), <div key="now" className="grid gap-5">{isOn(m) && <CricketNow m={m} />}<Momentum m={m} />{m.status === 'scheduled' ? <Squads m={m} /> : <Commentary m={m} limit={12} />}</div>],
    ...(cricket ? [['card', t('স্কোরকার্ড', 'Scorecard'), <Cards key="card" m={m} />] as [string, string, ReactNode]] : []),
    ['talk', cricket ? t('ধারাভাষ্য', 'Commentary') : t('সব ঘটনা', 'All events'), <Commentary key="talk" m={m} />], ['teams', t('দল', 'Teams'), <Squads key="teams" m={m} />],
  ]
  return (
    <div className={cn('min-h-[80dvh] pb-10', themeClass(theme))}>
      <Board m={m} />
      {failed && <p role="status" className="bg-gold py-2 text-[#10231a]"><span className="shell flex items-center gap-2 font-semibold"><CloudOff className="size-5" aria-hidden />{t('সংযোগ নেই। ফিরলে নিজে থেকে হালনাগাদ হবে।', 'No connection. The score updates when it returns.')}</span></p>}
      <div className="shell pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Share m={m} />
          <div role="group" aria-label={t('রঙের ধরন', 'Colours')} className="flex rounded-md border">{THEMES.map((k) => <button key={k} type="button" aria-pressed={theme === k} onClick={() => save(k)} className={cn('min-h-10 px-3 font-medium first:rounded-l-md last:rounded-r-md', theme === k ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}>{{ dark: t('গাঢ়', 'Dark'), light: t('হালকা', 'Light'), contrast: t('উচ্চ কনট্রাস্ট', 'High contrast') }[k]}</button>)}</div>
        </div>
        <Tabs.Root defaultValue="now" className="mt-5">
          <Tabs.List aria-label={t('ম্যাচের তথ্য', 'Match details')} className="scroll-x mb-5 flex gap-1 border-b [scrollbar-width:none]">{tabs.map(([k, text]) => <Tabs.Trigger key={k} value={k} className="-mb-px whitespace-nowrap border-b-3 focus-visible:outline-offset-[-3px] border-transparent px-4 py-2.5 font-medium text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-foreground">{text}</Tabs.Trigger>)}</Tabs.List>
          {tabs.map(([k, , body]) => <Tabs.Content key={k} value={k} tabIndex={-1}>{body}</Tabs.Content>)}
        </Tabs.Root>
        {fixtures}
      </div>
    </div>
  )
}

/** For an iframe on another website: the score, the pair in the middle and a link back. */
export function Embed({ initial, theme }: { initial: LiveView; theme: Theme }) {
  const { t } = useI18n(); const { m } = useLive(initial)
  return <div className={cn('min-h-dvh', themeClass(theme))}><Board m={m} /><div className="grid gap-4 p-4">{isOn(m) && <CricketNow m={m} />}{m.engine !== 'cricket' && m.status !== 'scheduled' && <Commentary m={m} limit={4} />}<a href={`/live/${m.slug}`} target="_blank" rel="noopener" className="font-semibold text-primary underline underline-offset-4">{t('পুরো স্কোরকার্ড দেখুন', 'Open the full scorecard')}</a></div></div>
}
