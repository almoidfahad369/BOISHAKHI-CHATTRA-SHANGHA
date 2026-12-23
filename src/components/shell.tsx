'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { ArrowLeftRight, Award, Banknote, Bell, Building2, CalendarDays, ChartColumn, ClipboardCheck, DatabaseBackup, Gavel, Globe, History, House, IdCard, Images, LogOut, MapPin, Medal, Megaphone, Menu, MessageSquare, Newspaper, Radio, Send, ShieldCheck, Trophy, UserCog, UserRound, UserRoundCheck, UsersRound, Volleyball, Wallet, X } from 'lucide-react'
import { logout } from '@/actions/auth'
import { cn } from '@/lib/utils'
import { useI18n } from './i18n-provider'
import { LanguageToggle } from './language-toggle'

const ICONS = { award: Award, bpl: Medal, money: Banknote, wallet: Wallet, bell: Bell, building: Building2, calendar: CalendarDays, chart: ChartColumn, attendance: ClipboardCheck, backup: DatabaseBackup, gavel: Gavel, history: History, home: House, card: IdCard, images: Images, pin: MapPin, notice: Megaphone, feedback: MessageSquare, news: Newspaper, live: Radio, send: Send, roles: ShieldCheck, trophy: Trophy, users: UserCog, profile: UserRound, approve: UserRoundCheck, members: UsersRound, sport: Volleyball }
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; count?: number }
export type NavGroup = { title?: string; items: NavItem[] }

export function Shell({ groups, name, role, home, unread, swap, children }: { groups: NavGroup[]; name: string; role: string; home: string; unread?: number; swap?: { href: string; label: string }; children: ReactNode }) {
  const { t, f } = useI18n(); const path = usePathname(); const [open, setOpen] = useState(false)
  const active = (href: string) => (href === home ? path === home : path === href || path.startsWith(`${href}/`))
  const foot = 'flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-left hover:bg-muted'
  const menu = (
    <div className="flex min-h-full flex-col">
      <nav aria-label={t('ড্যাশবোর্ড মেনু', 'Dashboard menu')} className="grid gap-4 p-3">
        {groups.map((g, i) => <div key={g.title ?? i}>{g.title && <p className="px-3 pb-1 text-[0.9rem] text-muted-foreground">{g.title}</p>}<ul>{g.items.map((n) => { const Icon = ICONS[n.icon]; const on = active(n.href); return <li key={n.href}><Link href={n.href} onClick={() => setOpen(false)} aria-current={on ? 'page' : undefined} className={cn('flex min-h-10 items-center gap-3 rounded-md px-3 font-medium', on ? 'bg-brand text-white' : 'hover:bg-muted')}><Icon className={cn('size-[1.15rem] shrink-0', !on && 'text-brand')} aria-hidden /><span className="min-w-0 flex-1 truncate">{n.label}</span>{!!n.count && <span className={cn('tnum rounded-sm px-1.5 text-sm font-bold leading-6', on ? 'bg-white text-brand' : 'bg-[#d90429] text-white')}>{f.num(n.count)}</span>}</Link></li> })}</ul></div>)}
      </nav>
      <div className="mt-auto border-t p-3">
        {swap && <Link href={swap.href} className={foot}><ArrowLeftRight className="size-[1.15rem]" aria-hidden />{swap.label}</Link>}
        <Link href="/" className={foot}><Globe className="size-[1.15rem]" aria-hidden />{t('ওয়েবসাইট', 'Website')}</Link>
        <form action={logout}><button className={foot}><LogOut className="size-[1.15rem]" aria-hidden />{t('লগআউট', 'Log out')}</button></form>
      </div>
    </div>
  )
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_1fr]">
      <aside className="no-print sticky top-0 hidden h-dvh overflow-y-auto border-r bg-card lg:block">
        <div className="flex h-full flex-col"><Link href={home} className="flex items-center gap-2.5 border-b px-4 py-3"><img src="/images/logo.png" alt="" width={42} height={42} /><span className="font-display text-lg font-extrabold leading-tight">{t('বৈশাখী ছাত্র সংঘ', 'Boishakhi Chhatra Shangha')}</span></Link><div className="min-h-0 flex-1 overflow-y-auto">{menu}</div></div>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="no-print sticky top-0 z-40 flex min-h-15 items-center gap-2 border-b bg-card px-3 sm:px-6">
          <button type="button" className="grid size-11 place-items-center rounded-md hover:bg-muted lg:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X className="size-6" /> : <Menu className="size-6" />}<span className="sr-only">{t('মেনু', 'Menu')}</span></button>
          <p className="min-w-0 flex-1 leading-tight"><span className="block truncate font-semibold">{name}</span><span className="block truncate text-[0.9rem] text-muted-foreground">{role}</span></p>
          <LanguageToggle />
          <Link href="/portal/notifications" className="relative grid size-11 place-items-center rounded-md hover:bg-muted" aria-label={unread ? t(`${f.num(unread)}টি নতুন বার্তা`, `${unread} new notifications`) : t('বার্তা', 'Notifications')}><Bell className="size-5" />{!!unread && <span className="tnum absolute -right-0.5 top-0.5 grid min-w-5 place-items-center rounded-full bg-[#d90429] px-1 text-[0.8rem] font-bold leading-5 text-white">{unread > 9 ? `${f.num(9)}+` : f.num(unread)}</span>}</Link>
        </header>
        {open && <div className="fixed inset-x-0 bottom-0 top-15 z-30 overflow-y-auto bg-card lg:hidden">{menu}</div>}
        <main id="main" className="min-w-0 flex-1 bg-muted/60 px-3 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  )
}
