import { NoSeason } from '@/components/bpl/no-season'
import { Button } from '@/components/ui/button'
import { Empty, PageHead, Panel, Table } from '@/components/ui/display'
import { Select } from '@/components/ui/form'
import { TabLinks } from '@/components/ui/tabs'
import { BOARDS, getLeaders, getTeams, openBpl, type Board } from '@/lib/bpl/data'
import { nameOf } from '@/lib/bpl/text'
import { OPTIONS, label, type Option } from '@/lib/labels'

export default async function Stats({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { t, f, season } = await openBpl('/admin/bpl/stats'); const q = await searchParams
  if (!season) return <NoSeason />
  const board = (Object.hasOwn(BOARDS, q.board ?? '') ? q.board : 'runs') as Board; const [list, teams] = await Promise.all([getLeaders(season.id, board, { team: q.team, role: q.role, limit: 50 }), getTeams(season.id, true)])
  const names: Record<Board, string> = { runs: t('সবচেয়ে বেশি রান', 'Most runs'), wickets: t('সবচেয়ে বেশি উইকেট', 'Most wickets'), strike_rate: t('সেরা স্ট্রাইক রেট', 'Best strike rate'), economy: t('সেরা ইকোনমি', 'Best economy'), sixes: t('সবচেয়ে বেশি ছক্কা', 'Most sixes'), fours: t('সবচেয়ে বেশি চার', 'Most fours') }
  const bowling = board === 'wickets' || board === 'economy'; const keep = new URLSearchParams(Object.entries({ team: q.team, role: q.role }).filter((x): x is [string, string] => !!x[1])).toString()
  const cell = (key: string, value: string) => <td key={key} className={key === board ? 'text-xl font-extrabold text-brand' : undefined}>{value}</td>
  return (
    <>
      <PageHead title={t('পরিসংখ্যান', 'Statistics')}>{t('সমাপ্ত ম্যাচের বল-বাই-বল স্কোর থেকে। স্ট্রাইক রেটে কমপক্ষে ১০ বল, ইকোনমিতে কমপক্ষে ১ ওভার লাগে।', 'From the ball-by-ball scores of completed matches. Strike rate needs 10 balls faced, economy needs one over.')}</PageHead>
      <TabLinks label={t('তালিকা', 'Leaderboard')} current={board} tabs={(Object.keys(BOARDS) as Board[]).map((k) => ({ key: k, label: names[k], href: `/admin/bpl/stats?board=${k}${keep && `&${keep}`}` }))} />
      <form className="mb-4 flex flex-wrap gap-2"><input type="hidden" name="board" value={board} /><Select name="team" defaultValue={q.team ?? ''} aria-label={t('দল', 'Team')} className="w-48"><option value="">{t('সব দল', 'All teams')}</option>{teams.map((x) => <option key={x.id} value={x.id}>{nameOf(x, f)}</option>)}</Select><Select name="role" defaultValue={q.role ?? ''} aria-label={t('ভূমিকা', 'Role')} className="w-44"><option value="">{t('সব ভূমিকা', 'All roles')}</option>{(OPTIONS.bplRole as Option[]).map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select><Button type="submit" variant="outline">{t('দেখুন', 'Show')}</Button></form>
      <Panel flush>{list.length ? <Table className="tnum" caption={names[board]} head={[t('খেলোয়াড়', 'Player'), t('দল', 'Team'), t('ম্যাচ', 'Mat'), ...(bowling ? [t('ওভার', 'Overs'), t('রান', 'Runs'), t('উইকেট', 'Wkts'), t('ইকোনমি', 'Econ')] : [t('রান', 'Runs'), t('সর্বোচ্চ', 'HS'), t('গড়', 'Avg'), t('স্ট্রাইক রেট', 'SR'), t('চার', '4s'), t('ছক্কা', '6s')]), t('ম্যাচ সেরা', 'MoM')]}>{list.map((p, i) => (
        <tr key={p.player_id}><td className="min-w-48"><span className="flex gap-3"><span className="w-5 text-muted-foreground">{f.num(i + 1)}</span><span><span className="font-semibold">{f.pick(p)}</span><span className="block text-[0.9rem] text-muted-foreground">{label('bplRole', p.playing_role, t)}</span></span></span></td><td className="whitespace-nowrap">{nameOf(p, f, 'team_name') || '—'}</td><td>{f.num(p.matches)}</td>
          {bowling ? [cell('overs', f.overs(p.balls_bowled)), cell('conceded', f.num(p.runs_conceded)), cell('wickets', f.num(p.wickets)), cell('economy', f.num(p.economy, 2))]
            : [cell('runs', f.num(p.runs)), cell('highest', f.num(p.highest)), cell('average', p.average === null ? '—' : f.num(p.average, 2)), cell('strike_rate', f.num(p.strike_rate, 1)), cell('fours', f.num(p.fours)), cell('sixes', f.num(p.sixes))]}<td>{f.num(p.mom_awards)}</td></tr>))}</Table>
        : <Empty title={t('এখনো পরিসংখ্যান নেই', 'No statistics yet')}>{t('বল-বাই-বল স্কোর করা ম্যাচ শেষ হলে খেলোয়াড়েরা এখানে আসবেন।', 'Players appear after a ball-by-ball match is completed.')}</Empty>}</Panel>
    </>
  )
}
