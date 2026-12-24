import type { Row } from '@/lib/utils'

/** Run outs, retirements and other dismissals are not credited to the bowler. */
export const bowlerTakes = (type: string) => ['bowled', 'caught', 'lbw', 'stumped', 'hit_wicket'].includes(type)
const legal = (b: Row) => !b.extra_type || b.extra_type === 'bye' || b.extra_type === 'legbye'

/** Batting and bowling cards of one innings, worked out from its balls. Undone balls must already be left out. */
export function scorecard(innings: Row, balls: Row[]) {
  const batting = new Map<string, Row>(); const bowling = new Map<string, Row>(); const fall: Row[] = []
  const bat = (id: string) => batting.get(id) ?? batting.set(id, { player_id: id, runs: 0, balls: 0, fours: 0, sixes: 0, out: null }).get(id)!
  // A batter who retired hurt may return, and is then not out again.
  const back = (id: string) => { const x = bat(id); if (x.out?.type === 'retired_hurt') x.out = null; return x }
  const bowl = (id: string) => bowling.get(id) ?? bowling.set(id, { player_id: id, balls: 0, runs: 0, wickets: 0, maidens: 0, extras: 0 }).get(id)!
  const overs = new Map<string, { bowler: string; legal: number; runs: number }>()
  let total = 0; let legalBalls = 0
  for (const b of balls) {
    const s = back(b.batsman_id); back(b.non_striker_id); const w = bowl(b.bowler_id)
    s.runs += b.runs; if (b.extra_type !== 'wide' && b.extra_type !== 'dead') s.balls++
    if (b.runs === 4) s.fours++
    if (b.runs === 6) s.sixes++
    const charged = b.runs + (b.extra_type === 'wide' || b.extra_type === 'noball' ? b.extra_runs : 0)
    w.runs += charged; if (b.extra_type === 'wide' || b.extra_type === 'noball') w.extras += b.extra_runs
    total += b.runs + b.extra_runs
    if (legal(b)) { w.balls++; legalBalls++ }
    const key = `${b.over_no}:${b.bowler_id}`; const over = overs.get(key) ?? overs.set(key, { bowler: b.bowler_id, legal: 0, runs: 0 }).get(key)!
    over.runs += charged; if (legal(b)) over.legal++
    if (b.wicket_type) {
      if (bowlerTakes(b.wicket_type)) w.wickets++
      bat(b.dismissed_id).out = { type: b.wicket_type, bowler_id: b.bowler_id, fielder_id: b.fielder_id }
      if (b.wicket_type !== 'retired_hurt') fall.push({ player_id: b.dismissed_id, wicket: fall.length + 1, runs: total, balls: legalBalls })
    }
  }
  for (const o of overs.values()) if (o.legal === 6 && o.runs === 0) bowl(o.bowler).maidens++
  // The next pair is known before they face a ball.
  if (!innings.is_closed) for (const id of [innings.striker_id, innings.non_striker_id]) if (id) back(id)
  return { batting: [...batting.values()], bowling: [...bowling.values()], fall }
}
export const rateOf = (runs: number, balls: number) => (balls ? (runs * 6) / balls : 0)
