import type { Metadata } from 'next'
import Link from 'next/link'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('পরিচিতি', 'About') } }

export default async function About() {
  const { t, f } = await getI18n()
  const client = await db()
  const [{ data: c }, { data: timeline }] = await Promise.all([client.from('club_profile').select('*').maybeSingle(), client.from('timeline_entries').select('*').order('year')])
  return (
    <>
      <section className="bg-brand-deep text-white">
        <div className="shell grid items-center gap-8 py-12 md:grid-cols-[1fr_auto] md:py-16">
          <div><h1 className="text-4xl sm:text-6xl">{f.pick(c, 'motto')}</h1><p className="mt-5 max-w-[60ch] whitespace-pre-line text-lg text-white/90">{f.pick(c, 'history')}</p><p className="mt-4 text-white/80">{f.pick(c, 'address')}</p><p className="mt-5 flex flex-wrap gap-x-6 gap-y-2 font-semibold text-gold"><Link href="/committee" className="underline underline-offset-4">{t('কমিটি', 'Committee')}</Link><Link href="/gallery" className="underline underline-offset-4">{t('গ্যালারি', 'Gallery')}</Link><Link href="/events" className="underline underline-offset-4">{t('ইভেন্ট', 'Events')}</Link></p></div>
          <img src="/images/logo.png" alt={t('ক্লাবের লোগো', 'Club crest')} width={240} height={240} className="w-40 md:w-60" />
        </div>
      </section>
      <div className="shell grid gap-10 py-14 md:grid-cols-2">
        {[[t('লক্ষ্য', 'Mission'), f.pick(c, 'mission')], [t('স্বপ্ন', 'Vision'), f.pick(c, 'vision')]].map(([h, b]) => <section key={h}><h2 className="text-3xl">{h}</h2><p className="mt-3 max-w-[60ch] whitespace-pre-line text-lg">{b}</p></section>)}
      </div>
      <section className="border-t bg-muted"><div className="shell py-14"><h2 className="text-3xl">{t('পথচলা', 'Our story so far')}</h2>
        <ol className="mt-6 border-l-3 border-brand">{timeline?.map((e) => <li key={e.id} className="relative pb-9 pl-7 last:pb-0"><span className="absolute -left-[9.5px] top-2 size-4 rounded-full border-3 border-muted bg-[#d90429]" aria-hidden /><p className="tnum text-3xl font-extrabold leading-none text-brand">{f.digits(e.year)}</p><h3 className="mt-1.5 text-xl">{f.pick(e, 'title')}</h3><p className="mt-1 max-w-[65ch] text-muted-foreground">{f.pick(e, 'body')}</p></li>)}</ol>
      </div></section>
    </>
  )
}
