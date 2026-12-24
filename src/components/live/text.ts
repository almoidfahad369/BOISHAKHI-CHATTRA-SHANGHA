import type { Format, T } from '@/lib/i18n'
import type { LiveEvent, LivePlayer, LiveSummary, Name, Side } from '@/lib/live/view'
import { label } from '@/lib/labels'

export const SIDES = ['a', 'b'] as const
export const say = (n: Name | null | undefined, f: Format) => (n ? f.pick({ x_bn: n.bn, x_en: n.en }, 'x') : '')
export const teamOf = (m: LiveSummary, s: Side, f: Format, t: T) => say(m[s], f) || t('নির্ধারিত হয়নি', 'To be decided')
export const versusOf = (m: LiveSummary, f: Format, t: T) => `${teamOf(m, 'a', f, t)} ${t('বনাম', 'v')} ${teamOf(m, 'b', f, t)}`
export const isOn = (m: Pick<LiveSummary, 'status'>) => m.status === 'live' || m.status === 'innings_break'
export const playerOf = (players: LivePlayer[], id: string | null, f: Format) => say(players.find((p) => p.id === id), f)

/** The part of play, for example first half, game 2 or innings break. */
export function phaseText(m: LiveSummary, f: Format, t: T): string {
  if (m.status === 'scheduled') return m.at ? f.dateTime(m.at) : t('সময় পরে জানানো হবে', 'Time to be announced')
  if (m.status === 'completed') return t('ম্যাচ শেষ', 'Match over')
  if (m.status === 'abandoned') return t('পরিত্যক্ত', 'Abandoned')
  if (m.engine === 'cricket') return m.status === 'innings_break' ? t('ইনিংস বিরতি', 'Innings break') : m.innings.length === 2 ? t('দ্বিতীয় ইনিংস', 'Second innings') : m.innings.length ? t('প্রথম ইনিংস', 'First innings') : t('টস হয়েছে', 'Toss done')
  if (m.engine === 'football') {
    if (m.phase === 'not_started') return t('শুরুর অপেক্ষা', 'About to start')
    if (m.phase === 'over') return m.period === 2 ? t('পূর্ণ সময়', 'Full time') : m.period === 4 ? t('অতিরিক্ত সময় শেষ', 'Extra time over') : t('টাইব্রেকার শেষ', 'Shoot-out over')
    if (m.phase === 'break') return m.period === 1 ? t('হাফ টাইম', 'Half time') : t('অতিরিক্ত সময়ের বিরতি', 'Extra-time break')
    return [t('শুরুর অপেক্ষা', 'About to start'), t('প্রথমার্ধ', 'First half'), t('দ্বিতীয়ার্ধ', 'Second half'), t('অতিরিক্ত সময়, প্রথম ভাগ', 'Extra time, first half'), t('অতিরিক্ত সময়, দ্বিতীয় ভাগ', 'Extra time, second half'), t('টাইব্রেকার', 'Shoot-out')][m.period]
  }
  if (m.engine === 'badminton') {
    if (m.phase === 'not_started') return t('শুরুর অপেক্ষা', 'About to start')
    if (m.phase === 'over') return t('খেলা শেষ', 'Play is over')
    const game = t(`গেম ${f.num(m.state.game ?? 1)}`, `Game ${m.state.game ?? 1}`)
    return m.phase === 'interval' ? `${game}, ${t('ইন্টারভ্যাল', 'interval')}` : m.phase === 'game_break' ? t('গেমের বিরতি', 'Between games') : game
  }
  if (!m.period) return t('খেলা চলছে', 'In progress')
  return m.phase === 'break' ? t(`পর্ব ${f.num(m.period)} শেষ`, `Period ${m.period} over`) : t(`পর্ব ${f.num(m.period)}`, `Period ${m.period}`)
}

/** The one line that sums up where the match stands. */
export function lineText(m: LiveSummary, f: Format, t: T): string {
  const w = m.winner ? teamOf(m, m.winner, f, t) : ''; const r = m.result
  if (m.status === 'abandoned' || r?.type === 'no_result') return t('ফল হয়নি', 'No result')
  if (m.status === 'completed') {
    const n = r?.margin ?? 0; const s = n === 1 ? '' : 's'; const dls = r?.revised ? t(' (সংশোধিত লক্ষ্য)', ' (revised target)') : ''
    if (!w) return r?.type === 'tie' ? t('ম্যাচ টাই', 'Match tied') : t('ম্যাচ ড্র', 'Match drawn')
    if (r?.type === 'runs') return t(`${w} ${f.num(n)} রানে জয়ী`, `${w} won by ${n} run${s}`) + dls
    if (r?.type === 'wickets') return t(`${w} ${f.num(n)} উইকেটে জয়ী`, `${w} won by ${n} wicket${s}`) + dls
    if (r?.type === 'super_over') return t(`সুপার ওভারে ${w} জয়ী`, `${w} won in the super over`)
    if (r?.type === 'walkover') return t(`${w} ওয়াকওভারে জয়ী`, `${w} won by walkover`)
    return m.state.shootout ? t(`টাইব্রেকারে ${w} জয়ী`, `${w} won the shoot-out`) : t(`${w} জয়ী`, `${w} won`)
  }
  if (!isOn(m)) return ''
  const chase = m.innings[1]; const need = chase?.target ? chase.target - chase.runs : 0; const left = chase ? chase.overs * 6 - chase.balls : 0
  if (need > 0 && left > 0) return t(`জয়ের জন্য ${f.num(left)} বলে ${f.num(need)} রান দরকার`, `Need ${need} run${need === 1 ? '' : 's'} from ${left} ball${left === 1 ? '' : 's'}`)
  if (m.engine === 'cricket' && m.status === 'innings_break') return t(`লক্ষ্য ${f.num(m.innings[0].runs + 1)}`, `Target ${m.innings[0].runs + 1}`)
  if (m.toss) { const side = teamOf(m, m.toss.side, f, t); return m.toss.decision === 'bat' ? t(`টস জিতে ব্যাটিং নিয়েছে ${side}`, `${side} won the toss and chose to bat`) : t(`টস জিতে বোলিং নিয়েছে ${side}`, `${side} won the toss and chose to bowl`) }
  return ''
}

export const EVENT_MARK: Record<string, string> = { goal: '⚽', penalty: '⚽', own_goal: '⚽', penalty_missed: '✕', yellow: '', red: '', substitution: '⇄' }
export function eventText(e: LiveEvent, m: LiveSummary, players: LivePlayer[], f: Format, t: T): string {
  const p = playerOf(players, e.player, f); const o = playerOf(players, e.other, f); const team = e.side ? teamOf(m, e.side, f, t) : ''
  if (e.kind === 'period_start') return phaseText({ ...m, status: 'live', phase: 'playing', period: e.period }, f, t) + t(' শুরু', ' started')
  if (e.kind === 'period_end') return m.engine === 'football' ? phaseText({ ...m, status: 'live', phase: [2, 4, 5].includes(e.period) ? 'over' : 'break', period: e.period }, f, t) : t(`পর্ব ${f.num(e.period)} শেষ`, `Period ${e.period} over`)
  if (e.kind === 'clock_pause') return t('খেলা থেমেছে', 'Play stopped')
  if (e.kind === 'clock_resume') return t('খেলা আবার শুরু', 'Play resumed')
  if (e.kind === 'stoppage') return t(`অতিরিক্ত ${f.num(e.value)} মিনিট`, `${e.value} minutes added`)
  if (e.kind === 'substitution') return t(`${team}: ${p} নামলেন, ${o} উঠলেন`, `${team}: ${p} on for ${o}`)
  if (e.kind === 'point') return t(`${team} ${f.num(e.value)} পয়েন্ট`, `${team} ${e.value} point${e.value === 1 ? '' : 's'}`)
  if (e.kind === 'server') return t(`সার্ভ করছে ${team}`, `${team} to serve`)
  const who = [p, team].filter(Boolean).join(', '); return `${label('footballEvent', e.kind, t)}: ${who}${e.kind === 'goal' && o ? t(` (সহায়তা ${o})`, ` (assist ${o})`) : ''}`
}
export const clockText = (seconds: number, f: Format) => `${f.digits(String(Math.floor(seconds / 60)).padStart(2, '0'))}:${f.digits(String(seconds % 60).padStart(2, '0'))}`
