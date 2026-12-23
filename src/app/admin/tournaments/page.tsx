import { RecordManager } from '@/components/admin/record-manager'
import { PageHead } from '@/components/ui/display'
import { Pager } from '@/components/ui/pager'
import { PAGE, loadChoices, loadRecords } from '@/lib/admin-data'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'

export default async function Tournaments({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requirePage('tournaments.manage', 'sports.manage')
  const [{ t, f }, q] = await Promise.all([getI18n(), searchParams]); const page = Math.max(1, Number(q.page) || 1)
  const [{ rows, total }, choices] = await Promise.all([loadRecords('tournaments', { page }), loadChoices(['sports', 'venues'], f, t)])
  return (
    <>
      <PageHead title={t('টুর্নামেন্ট', 'Tournaments')}>{t('টুর্নামেন্টের নামে চাপলে দল, খেলোয়াড়, নিলাম ও সূচি দেখা যাবে।', 'Open a tournament to manage its teams, players, auction and fixtures.')}</PageHead>
      <RecordManager resource="tournaments" rows={rows} choices={choices} hrefBase="/admin/tournaments" /><Pager page={page} size={PAGE} total={total} base="/admin/tournaments" />
    </>
  )
}
