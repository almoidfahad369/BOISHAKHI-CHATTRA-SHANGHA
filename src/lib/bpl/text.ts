import type { Format, T } from '@/lib/i18n'
import type { Row } from '@/lib/utils'

/** BPL rows keep the Bengali name in `name` and an optional English one in `name_en`. */
export const nameOf = (row: Row | null | undefined, f: Format, key = 'name') => f.pick(row ? { x_bn: row[key], x_en: row[`${key}_en`] } : null, 'x')
export const sideName = (m: Row, side: 'a' | 'b', f: Format, t: T) => {
  if (m[`${side}_name`]) return nameOf(m, f, `${side}_name`)
  const slot = m[`slot_${side}`] as string | null
  return slot ? t(`গ্রুপ ${slot[0]}-এর ${f.num(slot[1])} নম্বর`, `Group ${slot[0]}, place ${slot[1]}`) : t('নির্ধারিত হয়নি', 'To be decided')
}
export const versus = (m: Row, f: Format, t: T) => `${sideName(m, 'a', f, t)} ${t('বনাম', 'v')} ${sideName(m, 'b', f, t)}`
export const inningsOf = (m: Row, side: 'a' | 'b') => (m.innings as Row[] | null)?.find((i) => i.team_id && i.team_id === m[`team_${side}_id`])
export const isDone = (m: Row) => m.status === 'completed' || m.status === 'locked'

export function bplResult(m: Row, f: Format, t: T): string {
  if (m.status === 'live') {
    const chase = (m.innings as Row[] | null)?.[1]
    const need = chase?.target ? chase.target - chase.runs : 0; const left = chase ? chase.overs * 6 - chase.balls : 0
    if (need > 0 && left > 0) return t(`জয়ের জন্য ${f.num(left)} বলে ${f.num(need)} রান দরকার`, `Need ${need} runs from ${left} balls`)
    const toss = m.toss_info_json as Row | null
    if (!toss) return t('খেলা চলছে', 'In progress')
    const w = sideName(m, toss.winner_team_id === m.team_a_id ? 'a' : 'b', f, t)
    return toss.decision === 'bat' ? t(`টস জিতে ব্যাটিং নিয়েছে ${w}`, `${w} won the toss and chose to bat`) : t(`টস জিতে বোলিং নিয়েছে ${w}`, `${w} won the toss and chose to bowl`)
  }
  if (!isDone(m) || !m.result_json) return ''
  const r = m.result_json as Row
  if (r.type === 'tie') return t('ম্যাচ টাই', 'Match tied')
  if (r.type === 'no_result') return t('ফল হয়নি', 'No result')
  const w = sideName(m, r.winner_team_id === m.team_a_id ? 'a' : 'b', f, t); const dls = r.revised ? t(' (সংশোধিত লক্ষ্য)', ' (revised target)') : ''; const s = r.margin === 1 ? '' : 's'
  if (r.type === 'runs') return t(`${w} ${f.num(r.margin)} রানে জয়ী`, `${w} won by ${r.margin} run${s}`) + dls
  if (r.type === 'wickets') return t(`${w} ${f.num(r.margin)} উইকেটে জয়ী`, `${w} won by ${r.margin} wicket${s}`) + dls
  if (r.type === 'super_over') return t(`সুপার ওভারে ${w} জয়ী`, `${w} won in the super over`)
  return t(`${w} ওয়াকওভারে জয়ী`, `${w} won by walkover`)
}
