import type { Row } from '@/lib/utils'

/** The scoring state of one innings on the phone: the innings row and its balls. */
export type Live = { innings: Row; balls: Row[] }
const isLegal = (kind: unknown) => !kind || kind === 'bye' || kind === 'legbye'

/** All out, all overs bowled, or the target reached. */
export const isComplete = (i: Row) => i.wickets >= i.max_wickets || i.legal_balls >= i.overs_limit * 6 || (i.target !== null && i.total_runs >= i.target)

/**
 * Mirrors bpl_record_ball, so that a scorer sees each ball at once and can keep scoring without a connection.
 * The database stays the authority: every ball is sent and checked there. tests/bpl-engine.test.ts compares the two.
 */
export function applyBall({ innings: i, balls }: Live, p: Row, autoStrike: boolean, autoEnd = true): Live {
  if (i.is_closed || balls.some((b) => b.client_uuid === p.client_uuid)) return { innings: i, balls }
  const runs = Number(p.runs ?? 0); const taken = Number(p.extra_runs ?? 0); const kind = p.extra_type || null; const legal = isLegal(kind); const extra = taken + (kind === 'wide' || kind === 'noball' ? 1 : 0)
  const out = p.wicket_type ? p.dismissed_id || i.striker_id : null
  const ball: Row = {
    id: p.client_uuid, client_uuid: p.client_uuid, innings_id: i.id, seq: (balls.at(-1)?.seq ?? 0) + 1, over_no: Math.floor(i.legal_balls / 6), ball_no: (i.legal_balls % 6) + 1,
    batsman_id: i.striker_id, non_striker_id: i.non_striker_id, bowler_id: i.bowler_id, runs, extra_type: kind, extra_runs: extra, wicket_type: p.wicket_type || null, dismissed_id: out, fielder_id: p.fielder_id || null,
  }
  let s = i.striker_id; let n = i.non_striker_id; let bowler = i.bowler_id
  if (autoStrike && (runs + taken) % 2 === 1) [s, n] = [n, s]
  if (out) { if (s === out) s = p.next_batter_id || null; else n = p.next_batter_id || null }
  const next: Row = { ...i, total_runs: i.total_runs + runs + extra, wickets: i.wickets + (out && p.wicket_type !== 'retired_hurt' ? 1 : 0), legal_balls: i.legal_balls + (legal ? 1 : 0) }
  if (legal && next.legal_balls % 6 === 0) { bowler = null; if (autoStrike) [s, n] = [n, s] }
  next.is_closed = autoEnd && isComplete(next)
  return { innings: { ...next, striker_id: s, non_striker_id: n, bowler_id: bowler }, balls: [...balls, ball] }
}
export const applyCrease = ({ innings, balls }: Live, p: Row): Live => ({ innings: innings.is_closed ? innings : { ...innings, ...('striker_id' in p ? { striker_id: p.striker_id, non_striker_id: p.non_striker_id } : {}), bowler_id: p.bowler_id }, balls })
