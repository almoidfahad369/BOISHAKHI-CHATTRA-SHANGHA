import { NoticeList } from '@/components/site/notice-list'
import { Empty, PageHead, Panel } from '@/components/ui/display'
import { Pager } from '@/components/ui/pager'
import { getI18n } from '@/lib/i18n-server'
import { requireMember } from '@/lib/portal'
import { db } from '@/lib/supabase/server'

export default async function PortalNotices({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const [{ t }, , client, q] = await Promise.all([getI18n(), requireMember(), db(), searchParams]); const page = Math.max(1, Number(q.page) || 1)
  const { data, count } = await client.from('notices').select('*', { count: 'exact' }).order('is_pinned', { ascending: false }).order('published_at', { ascending: false }).range((page - 1) * 20, page * 20 - 1)
  return <><PageHead title={t('নোটিশ', 'Notices')} /><Panel>{data?.length ? <NoticeList notices={data} openFirst /> : <Empty title={t('কোনো নোটিশ নেই', 'No notices')} />}</Panel><Pager page={page} size={20} total={count ?? 0} base="/portal/notices" /></>
}
