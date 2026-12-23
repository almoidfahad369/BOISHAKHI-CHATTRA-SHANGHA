import { PointsTools, Recalculate } from '@/components/bpl/admin-tools'
import { NoSeason } from '@/components/bpl/no-season'
import { Button } from '@/components/ui/button'
import { Badge, Empty, PageHead, Panel, Table, TeamMark } from '@/components/ui/display'
import { getPoints, getSettings, openBpl } from '@/lib/bpl/data'
import { nameOf } from '@/lib/bpl/text'
import { mediaUrl } from '@/lib/env'
import type { Row } from '@/lib/utils'

export default async function Points() {
  const { t, f, season, editable } = await openBpl('/admin/bpl/points-table')
  if (!season) return <NoSeason />
  const [list, s] = await Promise.all([getPoints(season.id), getSettings(season.id)]); const groups = new Map<string, Row[]>()
  for (const r of list) { const key = `${r.tournament_id}|${r.group_name ?? ''}`; groups.set(key, [...(groups.get(key) ?? []), r]) }
  return (
    <>
      <PageHead title={t('পয়েন্ট টেবিল', 'Points table')} action={<div className="flex flex-wrap gap-2">{editable && <Recalculate season={season.id} />}<Button asChild variant="outline"><a href={`/api/admin/bpl/export/points-table?season=${season.id}`}>PDF</a></Button></div>}>{t(`জয় ${f.num(s.points_win)}, টাই বা ফলহীন ${f.num(s.points_tie)}, হার ${f.num(s.points_loss)}। প্রতিটি ফলের পর নিজে থেকে হালনাগাদ হয়।`, `Win ${s.points_win}, tie or no result ${s.points_tie}, loss ${s.points_loss}. Updates after every result.`)}</PageHead>
      {groups.size ? <div className="grid gap-5">{[...groups].map(([key, g]) => <Panel key={key} flush title={`${nameOf(g[0], f, 'tournament_name')}${g[0].group_name ? `, ${t('গ্রুপ', 'Group')} ${g[0].group_name}` : ''}`}><Table className="tnum" caption={t('পয়েন্ট টেবিল', 'Points table')} head={[t('দল', 'Team'), t('ম্যাচ', 'P'), t('জয়', 'W'), t('হার', 'L'), t('টাই/ফলহীন', 'T/NR'), ...(s.nrr_enabled ? [t('নেট রান রেট', 'NRR')] : []), t('পয়েন্ট', 'Pts'), '']}>{g.map((r) => (
        <tr key={r.id}><td><span className="flex min-w-48 items-center gap-3"><span className="w-5 text-muted-foreground">{f.num(r.place)}</span><TeamMark name={nameOf(r, f)} short={r.short_name} color={r.color} logo={mediaUrl(r.logo_url)} className="size-8 text-[0.8rem]" /><span className="font-semibold">{nameOf(r, f)}</span>{r.is_manual_override && <Badge tone="gold">{t('হাতে বদলানো', 'Manual')}</Badge>}</span></td><td>{f.num(r.played)}</td><td>{f.num(r.won)}</td><td>{f.num(r.lost)}</td><td>{f.num(r.tie)}</td>{s.nrr_enabled && <td className="whitespace-nowrap">{Number(r.nrr) > 0 && '+'}{f.num(r.nrr, 3)}</td>}<td className="text-xl font-extrabold text-brand">{f.num(r.points)}</td><td>{editable && <PointsTools row={r} />}</td></tr>))}</Table></Panel>)}</div>
        : <Panel><Empty title={t('পয়েন্ট টেবিল এখনো খালি', 'No points table yet')}>{t('রাউন্ড রবিন বা গ্রুপ পর্বের সূচি তৈরি হলে দলগুলো এখানে আসবে। নকআউটে পয়েন্ট টেবিল হয় না।', 'Teams appear once round-robin or group fixtures exist. A knockout has no points table.')}</Empty></Panel>}
    </>
  )
}
