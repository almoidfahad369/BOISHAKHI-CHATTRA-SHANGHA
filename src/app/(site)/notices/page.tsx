import type { Metadata } from 'next'
import { NoticeList } from '@/components/site/notice-list'
import { Empty, PageHead } from '@/components/ui/display'
import { Pager } from '@/components/ui/pager'
import { TabLinks } from '@/components/ui/tabs'
import { getI18n } from '@/lib/i18n-server'
import { OPTIONS } from '@/lib/labels'
import { db } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('নোটিশ বোর্ড', 'Notice board') } }
const SIZE = 20

export default async function Notices({ searchParams }: { searchParams: Promise<{ page?: string; type?: string }> }) {
  const { t } = await getI18n(); const q = await searchParams
  const page = Math.max(1, Number(q.page) || 1); const type = OPTIONS.noticeCategory.some((o) => o[0] === q.type) ? q.type! : 'all'
  let query = (await db()).from('notices').select('*', { count: 'exact' })
  if (type !== 'all') query = query.eq('category', type)
  const { data, count } = await query.order('is_pinned', { ascending: false }).order('published_at', { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1)
  return (
    <div className="shell max-w-4xl py-10"><PageHead title={t('নোটিশ বোর্ড', 'Notice board')} />
      <TabLinks label={t('নোটিশের ধরন', 'Notice types')} current={type} tabs={[{ key: 'all', href: '/notices', label: t('সব', 'All') }, ...OPTIONS.noticeCategory.map(([k, bn, en]) => ({ key: k, href: `/notices?type=${k}`, label: t(bn, en) }))]} />
      {data?.length ? <NoticeList notices={data} openFirst /> : <Empty title={t('এই বিভাগে কোনো নোটিশ নেই', 'No notices in this category')} />}
      <Pager page={page} size={SIZE} total={count ?? 0} base={type === 'all' ? '/notices' : `/notices?type=${type}`} />
    </div>
  )
}
