'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { Menu, X } from 'lucide-react'
import { useI18n } from '@/components/i18n-provider'
import { LanguageToggle } from '@/components/language-toggle'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function SiteHeader({ account }: { account: { href: string; staff: boolean } | null }) {
  const { t } = useI18n()
  const path = usePathname()
  const [open, setOpen] = useState(false)
  const links: [string, string][] = [
    ['/', t('হোম', 'Home')], ['/about', t('পরিচিতি', 'About')], ['/membership', t('সদস্যপদ', 'Membership')], ['/bpl', t('BPL ক্রিকেট', 'BPL Cricket')], ['/tournaments', t('টুর্নামেন্ট', 'Tournaments')],
    ['/news', t('সংবাদ ও আপডেট', 'News & Updates')], ['/contact', t('যোগাযোগ', 'Contact')],
  ]
  const here = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`))
  const item = (href: string, text: string, className: string) => (
    <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={here(href) ? 'page' : undefined} className={cn(className, here(href) && 'text-brand underline decoration-gold decoration-3 underline-offset-8')}>{text}</Link>
  )
  return (
    <header className="no-print sticky top-0 z-40 border-b bg-white text-[#10231a]">
      <div className="shell flex min-h-16 items-center gap-4">
        <Link href="/" onClick={() => setOpen(false)} className="flex min-w-0 items-center gap-2.5 py-2">
          <img src="/images/logo.png" alt="" width={46} height={46} />
          <span className="min-w-0 truncate font-display text-xl font-extrabold leading-tight sm:text-2xl">{t('বৈশাখী ছাত্র সংঘ', 'Boishakhi Chhatra Shangha')}</span>
        </Link>
        <nav aria-label={t('প্রধান মেনু', 'Main menu')} className="ml-auto hidden items-center gap-5 xl:flex">{links.map(([h, l]) => item(h, l, 'whitespace-nowrap py-2 font-medium hover:text-brand'))}</nav>
        <div className="ml-auto flex items-center gap-1 xl:ml-2">
          <LanguageToggle className="hidden sm:block" />
          <Button asChild size="sm" className="hidden bg-brand text-white sm:inline-flex"><Link href={account?.href ?? '/login'}>{account ? (account.staff ? t('ড্যাশবোর্ড', 'Dashboard') : t('আমার পোর্টাল', 'My portal')) : t('লগইন', 'Log in')}</Link></Button>
          <button type="button" className="grid size-11 place-items-center rounded-md hover:bg-muted xl:hidden" aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen(!open)}>
            {open ? <X className="size-6" /> : <Menu className="size-6" />}<span className="sr-only">{t('মেনু', 'Menu')}</span>
          </button>
        </div>
      </div>
      {open && (
        <nav id="mobile-menu" aria-label={t('মোবাইল মেনু', 'Mobile menu')} className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t bg-white xl:hidden">
          <div className="shell grid py-3">
            {links.map(([h, l]) => item(h, l, 'border-b py-3 text-lg font-medium'))}
            <div className="mt-4 flex items-center gap-3 pb-2"><Button asChild className="flex-1 bg-brand text-white"><Link href={account?.href ?? '/login'} onClick={() => setOpen(false)}>{account ? t('ড্যাশবোর্ড', 'Dashboard') : t('লগইন', 'Log in')}</Link></Button><LanguageToggle className="border" /></div>
          </div>
        </nav>
      )}
    </header>
  )
}
