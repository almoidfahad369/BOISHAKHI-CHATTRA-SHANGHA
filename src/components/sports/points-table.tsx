import { Table, TeamMark } from '@/components/ui/display'
import { mediaUrl } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'
import type { Row } from '@/lib/utils'

export const sortPoints = (rows: Row[]) => [...rows].sort((a, b) => b.points - a.points || (Number(b.nrr) - Number(a.nrr)) || b.gd - a.gd || b.gf - a.gf || String(a.name_bn).localeCompare(String(b.name_bn), 'bn'))

export async function PointsTable({ rows, engine }: { rows: Row[]; engine: string }) {
  const { t, f } = await getI18n(); const cricket = engine === 'cricket'
  const groups = Map.groupBy(rows, (r) => (r.group_name as string) || '')
  const head = [t('দল', 'Team'), t('ম্যাচ', 'P'), t('জয়', 'W'), t('হার', 'L'), cricket ? t('টাই/ফলহীন', 'T/NR') : t('ড্র', 'D'), ...(cricket ? [t('নেট রান রেট', 'NRR')] : [t('পক্ষে', 'GF'), t('বিপক্ষে', 'GA'), t('ব্যবধান', 'GD')]), t('পয়েন্ট', 'Pts')]
  return (
    <div className="grid gap-6">{[...groups].map(([g, list]) => (
      <div key={g} className="overflow-hidden rounded-lg border bg-card">{g && <h3 className="border-b px-5 py-3 text-xl">{t('গ্রুপ', 'Group')} {g}</h3>}
        <Table head={head} caption={t('পয়েন্ট টেবিল', 'Points table')} className="tnum">{sortPoints(list).map((r, i) => (
          <tr key={r.team_id}><td><span className="flex min-w-44 items-center gap-3"><span className="w-5 text-muted-foreground">{f.num(i + 1)}</span><TeamMark name={f.pick(r)} short={r.short_name} color={r.color} logo={mediaUrl(r.logo_url)} className="size-8 text-[0.8rem]" /><span className="font-semibold">{f.pick(r)}</span></span></td><td>{f.num(r.played)}</td><td>{f.num(r.won)}</td><td>{f.num(r.lost)}</td><td>{f.num(r.tied)}</td>{cricket ? <td className="whitespace-nowrap">{Number(r.nrr) > 0 && '+'}{f.num(r.nrr, 3)}</td> : <><td>{f.num(r.gf)}</td><td>{f.num(r.ga)}</td><td>{Number(r.gd) > 0 && '+'}{f.num(r.gd)}</td></>}<td className="text-xl font-extrabold text-primary">{f.num(r.points)}</td></tr>
        ))}</Table></div>))}</div>
  )
}
