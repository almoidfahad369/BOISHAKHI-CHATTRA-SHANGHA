import Link from 'next/link'
import { notFound } from 'next/navigation'
import { LotteryRoom, type LotteryView } from '@/components/live/lottery'
import { Empty, PageHead, Panel } from '@/components/ui/display'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'

/** Opens with a tournament, or with a sport such as /admin/tournaments/football/lottery to choose one. */
export default async function TournamentLottery({ params }: { params: Promise<{ id: string }> }) {
  await requirePage('lottery.manage'); const [{ t, f }, { id }, client] = await Promise.all([getI18n(), params, db()])
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    const { data: sport } = await client.from('sports').select('*').eq('key', id).maybeSingle(); if (!sport) notFound()
    const { data: list } = await client.from('tournament_list').select('*').eq('sport_key', id).neq('status', 'completed').neq('format', 't20_auction').order('year', { ascending: false })
    return <><PageHead title={t(`${f.pick(sport)}: দল লটারি`, `${f.pick(sport)}: team lottery`)} /><Panel>{list?.length ? <ul className="divide-y">{list.map((x) => <li key={x.id}><Link href={`/admin/tournaments/${x.id}/lottery`} className="block py-3 text-lg font-semibold hover:text-brand">{f.pick(x)}</Link></li>)}</ul> : <Empty title={t('এই খেলার কোনো চলমান টুর্নামেন্ট নেই', 'No current tournament in this sport')} />}</Panel></>
  }
  const { data: x } = await client.from('tournament_list').select('*').eq('id', id).maybeSingle(); if (!x) notFound()
  const { data, error } = await client.rpc('lottery_view', { p_season: null, p_tournament: id }); if (error) throw error
  return <><Link href={`/admin/tournaments/${id}`} className="font-semibold text-brand hover:underline">{f.pick(x)}</Link><PageHead title={t('দল লটারি', 'Team lottery')}>{t('অনুমোদিত খেলোয়াড়দের সমানভাবে দলে ভাগ করে। শুধু সুপার অ্যাডমিন করতে পারেন।', 'Divides approved players equally between the teams. Super Admin only.')}</PageHead><LotteryRoom view={data as LotteryView} base="/api/admin/tournaments/lottery" query={`?tournament=${id}`} teamsHref={`/admin/tournaments/${id}?tab=teams`} /></>
}
