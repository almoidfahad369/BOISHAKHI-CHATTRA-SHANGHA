import type { Format, T } from './i18n'
import type { Row } from './utils'

export const teamName = (m: Row, side: 'a' | 'b', f: Format, t: T) => f.pick(m, side) || t('নির্ধারিত হয়নি', 'To be decided')

/** The score line for one side, for every sport. */
export function sideScore(m: Row, side: 'a' | 'b', f: Format): { main: string; note?: string } | null {
  if (m.status === 'scheduled') return null
  if (m.engine === 'cricket') {
    const i = (m.innings as Row[] | null)?.find((x) => x.team_id === m[`team_${side}_id`])
    return i ? { main: `${f.num(i.runs)}/${f.num(i.wickets)}`, note: f.overs(i.balls) } : null
  }
  return { main: f.num(m[`score_${side}`]) }
}

export function resultText(m: Row, f: Format, t: T): string {
  if (m.status === 'abandoned') return t('ম্যাচ পরিত্যক্ত, ফল হয়নি', 'Match abandoned, no result')
  if (m.status === 'live') {
    const chase = (m.innings as Row[] | null)?.[1]
    if (chase?.target) {
      const need = chase.target - chase.runs; const balls = chase.overs * 6 - chase.balls
      if (need > 0 && balls > 0) return t(`জয়ের জন্য ${f.num(balls)} বলে ${f.num(need)} রান দরকার`, `Need ${need} runs from ${balls} balls`)
    }
    if (m.toss_winner_id) {
      const w = m.toss_winner_id === m.team_a_id ? 'a' : 'b'
      return m.toss_decision === 'bat' ? t(`টস জিতে ব্যাটিং নিয়েছে ${f.pick(m, w)}`, `${f.pick(m, w)} won the toss and chose to bat`) : t(`টস জিতে বোলিং নিয়েছে ${f.pick(m, w)}`, `${f.pick(m, w)} won the toss and chose to bowl`)
    }
    return t('খেলা চলছে', 'In progress')
  }
  if (m.status !== 'completed') return ''
  if (!m.winner_team_id) return m.result_type === 'tie' ? t('ম্যাচ টাই', 'Match tied') : t('ম্যাচ ড্র', 'Match drawn')
  const w = f.pick(m, m.winner_team_id === m.team_a_id ? 'a' : 'b')
  if (m.result_type === 'runs') return t(`${w} ${f.num(m.result_margin)} রানে জয়ী`, `${w} won by ${m.result_margin} run${m.result_margin === 1 ? '' : 's'}`)
  if (m.result_type === 'wickets') return t(`${w} ${f.num(m.result_margin)} উইকেটে জয়ী`, `${w} won by ${m.result_margin} wicket${m.result_margin === 1 ? '' : 's'}`)
  if (m.result_type === 'walkover') return t(`${w} ওয়াকওভারে জয়ী`, `${w} won by walkover`)
  if (m.result_type === 'tie') return t(`টাই, ${w} বিজয়ী ঘোষিত`, `Tied, ${w} declared winner`)
  return t(`${w} জয়ী`, `${w} won`)
}

export const rate = (runs: number, balls: number) => (balls > 0 ? (runs * 6) / balls : 0)
