import Link from 'next/link'
import type { ReactNode } from 'react'
import { SiteHeader } from '@/components/site/header'
import { getAccess, isStaff } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const [{ t, f }, access, { data: club }] = await Promise.all([getI18n(), getAccess(), (await db()).from('club_profile').select('*').maybeSingle()])
  const groups: [string, [string, string][]][] = [
    [t('ক্লাব', 'Club'), [['/about', t('পরিচিতি ও ইতিহাস', 'About and history')], ['/committee', t('কমিটি', 'Committee')], ['/gallery', t('গ্যালারি', 'Gallery')], ['/news', t('সংবাদ', 'News')], ['/notices', t('নোটিশ', 'Notices')], ['/contact', t('যোগাযোগ', 'Contact')]]],
    [t('খেলা', 'Sport'), [['/bpl', t('BPL ক্রিকেট', 'BPL Cricket')], ['/tournaments', t('টুর্নামেন্ট', 'Tournaments')], ['/live', t('লাইভ ম্যাচ', 'Live matches')], ['/events', t('ইভেন্ট ক্যালেন্ডার', 'Event calendar')]]],
    [t('সদস্যপদ', 'Membership'), [['/membership', t('সদস্যপদ সম্পর্কে', 'About membership')], ['/register', t('সদস্য হতে আবেদন', 'Apply for membership')], ['/register/status', t('আবেদনের অবস্থা', 'Application status')], ['/login', t('সদস্য লগইন', 'Member login')]]],
  ]
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader account={access ? { href: isStaff(access) ? '/admin' : '/portal', staff: isStaff(access) } : null} />
      <main id="main" className="flex-1">{children}</main>
      <footer className="no-print bg-brand-deep text-white">
        <div className="shell grid gap-10 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <img src="/images/logo.png" alt="" width={72} height={72} loading="lazy" />
            <p className="mt-4 font-display text-2xl font-bold">{f.pick(club) || t('বৈশাখী ছাত্র সংঘ', 'Boishakhi Chhatra Shangha')}</p>
            <address className="mt-2 not-italic text-white/80">
              {f.pick(club, 'address')}<br />{t('স্থাপিত', 'Founded')} {club && f.digits(club.founded_year)}
              {club?.phone && <><br /><a className="underline-offset-4 hover:underline" href={`tel:${club.phone}`}>{f.digits(club.phone)}</a></>}
              {club?.email && <><br /><a className="underline-offset-4 hover:underline" href={`mailto:${club.email}`}>{club.email}</a></>}
            </address>
            <div className="mt-3 flex gap-4">{club?.facebook_url && <a className="underline underline-offset-4" href={club.facebook_url} rel="noopener">{t('ফেসবুক', 'Facebook')}</a>}{club?.youtube_url && <a className="underline underline-offset-4" href={club.youtube_url} rel="noopener">{t('ইউটিউব', 'YouTube')}</a>}</div>
          </div>
          {groups.map(([title, links]) => (
            <nav key={title} aria-label={title}><h2 className="text-lg">{title}</h2><ul className="mt-2">{links.map(([href, text]) => <li key={href}><Link href={href} className="inline-block py-1.5 text-white/85 underline-offset-4 hover:text-white hover:underline">{text}</Link></li>)}</ul></nav>
          ))}
        </div>
        <div className="border-t border-white/10">
          <p className="shell py-5 text-center text-sm text-white/70">সৌজন্যে — আল মুঈদ ফাহাদ</p>
        </div>
      </footer>
    </div>
  )
}
