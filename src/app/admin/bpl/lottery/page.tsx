import { LotteryRoom, type LotteryView } from '@/components/live/lottery'
import { NoSeason } from '@/components/bpl/no-season'
import { PageHead } from '@/components/ui/display'
import { openBpl } from '@/lib/bpl/data'

export default async function Lottery() {
  const { t, season, client } = await openBpl('/admin/bpl/lottery'); if (!season) return <NoSeason />
  const { data, error } = await client.rpc('lottery_view', { p_season: season.id, p_tournament: null }); if (error) throw error
  return <><PageHead title={t('দল লটারি', 'Team lottery')}>{t('অনুমোদিত খেলোয়াড়দের সমানভাবে দলে ভাগ করে। শুধু সুপার অ্যাডমিন করতে পারেন।', 'Divides approved players equally between the teams. Super Admin only.')}</PageHead><LotteryRoom view={data as LotteryView} base="/api/admin/bpl/lottery" query="" teamsHref="/admin/bpl/teams" /></>
}
