import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { mediaUrl } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'

type Props = { params: Promise<{ id: string }> }
const load = cache(async (id: string) => (await (await db()).from('news').select('*').eq('id', id).maybeSingle()).data)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { f } = await getI18n(); const n = await load((await params).id)
  return n ? { title: f.pick(n, 'title'), description: f.pick(n, 'summary'), openGraph: { images: mediaUrl(n.cover_url) ? [mediaUrl(n.cover_url)!] : undefined } } : {}
}
export default async function Story({ params }: Props) {
  const { t, f } = await getI18n(); const n = await load((await params).id)
  if (!n) notFound()
  return (
    <article className="shell max-w-3xl py-10">
      <Link href="/news" className="font-semibold text-brand underline-offset-4 hover:underline">{t('সব সংবাদ', 'All news')}</Link>
      <h1 className="mt-3 text-4xl sm:text-5xl">{f.pick(n, 'title')}</h1><time className="mt-3 block text-muted-foreground" dateTime={n.published_at}>{f.date(n.published_at)}</time>
      {n.cover_url && <img src={mediaUrl(n.cover_url)!} alt="" className="mt-6 w-full rounded-lg" />}
      <div className="mt-6 whitespace-pre-line text-lg leading-relaxed">{f.pick(n, 'body') || f.pick(n, 'summary')}</div>
    </article>
  )
}
