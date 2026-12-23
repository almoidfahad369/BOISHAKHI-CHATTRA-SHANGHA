import type { Metadata } from 'next'
import { GalleryGrid } from '@/components/site/gallery-grid'
import { Empty, PageHead } from '@/components/ui/display'
import { Pager } from '@/components/ui/pager'
import { TabLinks } from '@/components/ui/tabs'
import { mediaUrl } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'
import { OPTIONS } from '@/lib/labels'
import { db } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('গ্যালারি', 'Gallery') } }
const SIZE = 24

export default async function Gallery({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  const { t, f } = await getI18n(); const q = await searchParams; const page = Math.max(1, Number(q.page) || 1)
  const tabs = [{ key: 'all', href: '/gallery', label: t('সব', 'All') }, ...OPTIONS.galleryCategory.map(([k, bn, en]) => ({ key: k as string, href: `/gallery?type=${k}`, label: t(bn, en) })), { key: 'video', href: '/gallery?type=video', label: t('ভিডিও', 'Videos') }]
  const type = tabs.some((x) => x.key === q.type) ? q.type! : 'all'
  let query = (await db()).from('gallery_items').select('*', { count: 'exact' })
  if (type === 'video') query = query.eq('kind', 'video')
  else if (type !== 'all') query = query.eq('category', type)
  const { data, count } = await query.order('taken_on', { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1)
  return (
    <div className="shell py-10"><PageHead title={t('গ্যালারি', 'Gallery')} /><TabLinks label={t('গ্যালারির বিভাগ', 'Gallery categories')} current={type} tabs={tabs} />
      {data?.length ? <GalleryGrid items={data.map((g) => ({ id: g.id, kind: g.kind, title: f.pick(g, 'title'), date: f.date(g.taken_on), url: mediaUrl(g.media_url)! }))} />
        : <Empty title={t('এখানে এখনো কোনো ছবি যোগ হয়নি', 'No photos here yet')} className="rounded-lg border">{t('খেলা ও অনুষ্ঠানের ছবি যোগ হলে এখানে দেখা যাবে।', 'Photos from matches and events will appear here.')}</Empty>}
      <Pager page={page} size={SIZE} total={count ?? 0} base={type === 'all' ? '/gallery' : `/gallery?type=${type}`} />
    </div>
  )
}
