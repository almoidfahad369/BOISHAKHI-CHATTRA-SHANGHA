import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Badge, Empty, PageHead } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'
import { todayInDhaka } from '@/lib/i18n'
import { label } from '@/lib/labels'
import { db } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('ইভেন্ট ক্যালেন্ডার', 'Event calendar') } }
const dhakaDay = (iso: string) => new Date(Date.parse(iso) + 21_600_000).toISOString().slice(0, 10)
const shift = (month: string, by: number) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7) }

export default async function Events({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { t, f } = await getI18n(); const today = todayInDhaka(); const asked = (await searchParams).month
  const month = asked && /^20\d\d-(0[1-9]|1[0-2])$/.test(asked) ? asked : today.slice(0, 7)
  const from = `${month}-01T00:00:00+06:00`; const to = `${shift(month, 1)}-01T00:00:00+06:00`
  const client = await db()
  const [{ data: events }, { data: matches }] = await Promise.all([
    client.from('events').select('*').gte('starts_at', from).lt('starts_at', to).order('starts_at'),
    client.from('match_list').select('*').gte('scheduled_at', from).lt('scheduled_at', to).order('scheduled_at'),
  ])
  const items = [...(events ?? []).map((e) => ({ id: e.id, at: e.starts_at, title: f.pick(e, 'title'), sub: f.pick(e, 'location'), body: f.pick(e, 'body'), tag: label('eventKind', e.kind, t), href: null as string | null })),
    ...(matches ?? []).map((m) => ({ id: m.id, at: m.scheduled_at, title: `${f.pick(m, 'a') || t('নির্ধারিত হয়নি', 'To be decided')} ${t('বনাম', 'v')} ${f.pick(m, 'b') || t('নির্ধারিত হয়নি', 'To be decided')}`, sub: f.pick(m, 'tournament'), body: '', tag: t('ম্যাচ', 'Match'), href: `/live/${m.public_slug}` }))].sort((a, b) => a.at.localeCompare(b.at))
  const [y, m] = month.split('-').map(Number); const days = new Date(Date.UTC(y, m, 0)).getUTCDate(); const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const byDay = Map.groupBy(items, (i) => dhakaDay(i.at))
  const week = [t('রবি', 'Sun'), t('সোম', 'Mon'), t('মঙ্গল', 'Tue'), t('বুধ', 'Wed'), t('বৃহঃ', 'Thu'), t('শুক্র', 'Fri'), t('শনি', 'Sat')]
  const nav = 'grid size-11 place-items-center rounded-md border hover:bg-muted'
  return (
    <div className="shell py-10">
      <PageHead title={t('ইভেন্ট ক্যালেন্ডার', 'Event calendar')} action={
        <div className="flex items-center gap-2"><Link href={`/events?month=${shift(month, -1)}`} className={nav} aria-label={t('আগের মাস', 'Previous month')}><ChevronLeft className="size-5" /></Link><p className="min-w-40 text-center font-display text-xl font-bold" aria-live="polite">{f.monthYear(`${month}-15`)}</p><Link href={`/events?month=${shift(month, 1)}`} className={nav} aria-label={t('পরের মাস', 'Next month')}><ChevronRight className="size-5" /></Link></div>} />
      <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
        <div className="self-start overflow-hidden rounded-lg border">
          <div className="grid grid-cols-7 bg-muted text-center text-[0.95rem] font-medium text-muted-foreground">{week.map((d) => <span key={d} className="py-2">{d}</span>)}</div>
          <ol className="grid grid-cols-7">
            {Array.from({ length: lead }, (_, i) => <li key={`x${i}`} className="border-t" aria-hidden />)}
            {Array.from({ length: days }, (_, i) => {
              const key = `${month}-${String(i + 1).padStart(2, '0')}`; const list = byDay.get(key) ?? []
              return <li key={key} className={cn('min-h-16 border-t p-1.5 sm:min-h-24 sm:p-2', key === today && 'bg-gold/30')}><span className={cn('tnum text-lg', list.length && 'font-bold text-brand')}>{f.num(i + 1)}</span>{list.slice(0, 2).map((e) => <a key={e.id} href={`#e-${e.id}`} className="mt-1 hidden truncate rounded-sm bg-brand px-1.5 text-[0.85rem] leading-6 text-white sm:block">{e.title}</a>)}{list.length > 2 && <span className="hidden text-sm sm:block">+{f.num(list.length - 2)}</span>}{list.length > 0 && <span className="mt-1 block size-2 rounded-full bg-brand sm:hidden"><span className="sr-only">{f.num(list.length)}</span></span>}</li>
            })}
          </ol>
        </div>
        <div>{items.length ? <ul className="divide-y border-y">{items.map((e) => <li key={e.id} id={`e-${e.id}`} className="scroll-mt-24 py-4"><div className="flex items-center justify-between gap-3"><time className="font-semibold text-brand" dateTime={e.at}>{f.dateTime(e.at)}</time><Badge>{e.tag}</Badge></div><h2 className="mt-1 text-xl">{e.href ? <Link href={e.href} className="hover:text-brand">{e.title}</Link> : e.title}</h2><p className="text-muted-foreground">{e.sub}</p>{e.body && <p className="mt-1">{e.body}</p>}</li>)}</ul> : <Empty title={t('এই মাসে কোনো ইভেন্ট নেই', 'Nothing scheduled this month')} className="rounded-lg border" />}</div>
      </div>
    </div>
  )
}
