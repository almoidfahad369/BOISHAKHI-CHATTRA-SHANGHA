import { Categories, LotteryRoom, type LotteryView } from '@/components/live/lottery'
import { NoSeason } from '@/components/bpl/no-season'
import { PageHead } from '@/components/ui/display'
import { can } from '@/lib/auth'
import { openBpl } from '@/lib/bpl/data'

export default async function Lottery() {
  const { t, season, client, access } = await openBpl('/admin/bpl/lottery'); if (!season) return <NoSeason />
  const { data, error } = await client.rpc('lottery_view', { p_season: season.id, p_tournament: null }); if (error) throw error
  const view = data as LotteryView
  return <>
    <PageHead title={t('দল লটারি', 'Team lottery')}>{t('প্রতিটি দল প্রতিটি ক্যাটাগরি থেকে সমান সংখ্যক খেলোয়াড় পায়। সুপার অ্যাডমিন চালান, সবাই দেখতে পারেন।', 'Every team gets the same number of players from every category. A Super Admin runs it, everyone may watch.')}</PageHead>
    <div className="grid gap-5">
      <LotteryRoom view={view} base="/api/admin/bpl/lottery" query="" teamsHref="/admin/bpl/teams" canManage={can(access, 'lottery.manage')} />
      <Categories view={view} base="/api/admin/bpl/lottery" query="" canManage={can(access, 'bpl.manage')} />
    </div>
  </>
}
