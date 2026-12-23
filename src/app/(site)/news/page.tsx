import type { Metadata } from 'next'
import Link from 'next/link'
import { Empty, PageHead } from '@/components/ui/display'
import { Pager } from '@/components/ui/pager'
import { mediaUrl } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('সংবাদ', 'News') } }
const SIZE = 12

export default async function News({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { t, f } = await getI18n()
  const page = Math.max(1, Number((await searchParams).page) || 1)
  const { data, count } = await (await db()).from('news').select('*', { count: 'exact' }).order('published_at', { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1)
  return (
    <div className="shell py-10"><PageHead title={t('সংবাদ', 'News')} />
      {!data?.length ? <Empty title={t('এখনো কোনো সংবাদ প্রকাশ হয়নি', 'No news yet')} className="rounded-lg border" /> : (
        <ul className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">{data.map((n) => <li key={n.id}><Link href={`/news/${n.id}`} className="group block"><img src={mediaUrl(n.cover_url) ?? '/images/hero-ground.jpg'} alt="" className="aspect-[16/10] w-full rounded-lg object-cover" loading="lazy" /><h2 className="mt-3 text-xl group-hover:text-brand">{f.pick(n, 'title')}</h2><p className="mt-1 line-clamp-2 text-muted-foreground">{f.pick(n, 'summary')}</p><time className="text-[0.95rem] text-muted-foreground" dateTime={n.published_at}>{f.date(n.published_at)}</time></Link></li>)}</ul>
      )}
      <Pager page={page} size={SIZE} total={count ?? 0} base="/news" />
    </div>
  )
}
