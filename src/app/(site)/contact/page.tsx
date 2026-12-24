import type { Metadata } from 'next'
import Link from 'next/link'
import { Mail, MapPin, Phone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHead } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('যোগাযোগ', 'Contact') } }

export default async function Contact() {
  const [{ t, f }, client] = await Promise.all([getI18n(), db()]); const { data: c } = await client.from('club_profile').select('*').maybeSingle(); const address = f.pick(c, 'address')
  const row = 'flex items-start gap-4 border-b py-5'; const icon = 'mt-1 size-6 shrink-0 text-brand'
  return (
    <div className="shell py-10"><PageHead title={t('যোগাযোগ', 'Contact')}>{t('খেলা, সদস্যপদ বা স্পন্সরশিপ নিয়ে যেকোনো প্রশ্নে যোগাযোগ করুন।', 'Reach us about matches, membership or sponsorship.')}</PageHead>
      <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
        <address className="border-t not-italic">
          <p className={row}><MapPin className={icon} aria-hidden /><span><strong className="block font-display text-xl">{f.pick(c) || t('বৈশাখী ছাত্র সংঘ', 'Boishakhi Chhatra Shangha')}</strong>{address}{address && <a className="mt-1 block font-semibold text-brand underline underline-offset-4" target="_blank" rel="noopener" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}>{t('মানচিত্রে দেখুন', 'Open in maps')}</a>}</span></p>
          {c?.phone && <p className={row}><Phone className={icon} aria-hidden /><a className="tnum text-2xl font-bold hover:underline" href={`tel:${c.phone}`}>{f.digits(c.phone)}</a></p>}
          {c?.email && <p className={row}><Mail className={icon} aria-hidden /><a className="text-lg font-semibold underline-offset-4 hover:underline" href={`mailto:${c.email}`}>{c.email}</a></p>}
          {(c?.facebook_url || c?.youtube_url) && <p className="flex flex-wrap gap-3 pt-5">{c.facebook_url && <Button asChild variant="outline"><a href={c.facebook_url} target="_blank" rel="noopener">{t('ফেসবুক পাতা', 'Facebook page')}</a></Button>}{c.youtube_url && <Button asChild variant="outline"><a href={c.youtube_url} target="_blank" rel="noopener">{t('ইউটিউব চ্যানেল', 'YouTube channel')}</a></Button>}</p>}
        </address>
        <section className="self-start rounded-lg bg-muted p-6"><h2 className="text-2xl">{t('সদস্যরা সরাসরি লিখতে পারেন', 'Members can write to us directly')}</h2><p className="mt-2 text-muted-foreground">{t('পোর্টালে লগইন করে মতামত বা অভিযোগ জানালে কমিটি উত্তর দেয়।', 'Log in to the portal to send a message or complaint. The committee replies there.')}</p><Button asChild className="mt-4"><Link href="/portal/feedback">{t('মতামত পাঠান', 'Send a message')}</Link></Button></section>
      </div>
    </div>
  )
}
