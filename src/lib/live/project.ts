import type { LiveEvent, LiveSummary, Side } from './view'

/** The part of a match that follows from its events. */
export type Projection = Pick<LiveSummary, 'score' | 'sets' | 'phase' | 'period' | 'state' | 'clock'>
type Input = Pick<LiveSummary, 'engine' | 'rules' | 'a' | 'b'>
const other = (s: Side): Side => (s === 'a' ? 'b' : 'a')

/**
 * Mirrors match_project in the database, so that the scorer sees every tap at once and can go on without a connection.
 * The database stays the authority. tests/live-project.test.ts plays random matches and compares the two.
 */
export function project({ engine, rules: r, a, b }: Input, events: LiveEvent[]): Projection {
  const score = { a: 0, b: 0 }; const now = { a: 0, b: 0 }; const shots = { a: 0, b: 0 }; const sets: { a: number; b: number }[] = []
  let phase = 'not_started'; let period = 0; let open = false; let run: number | null = null; let seconds = 0; let stoppage = 0; let server: string | null = null; let winner: Side | null = null; let rest = false
  const id = (s: Side | null) => (s === 'a' ? a?.id : s === 'b' ? b?.id : null) ?? null
  const hold = (at: number) => { if (run !== null) seconds += Math.round((at - run) / 1000); run = null }
  for (const e of events) {
    const at = new Date(e.at).getTime(); let side = e.side
    if (engine === 'badminton') {
      if (e.kind === 'server') server = id(side)
      else if (e.kind === 'point' && side && !winner) {
        if (rest || period === 0) { period++; now.a = 0; now.b = 0; rest = false }
        now[side]++; server = id(side); phase = 'playing'; const top = Math.max(now.a, now.b); const half = Math.floor((r.gamePoints + 1) / 2)
        if ((top >= r.gamePoints && Math.abs(now.a - now.b) >= 2) || top >= r.pointCap) {
          sets.push({ ...now }); score[now.a > now.b ? 'a' : 'b']++; rest = true; phase = 'game_break'
          if (Math.max(score.a, score.b) > Math.floor(r.bestOf / 2)) { winner = score.a > score.b ? 'a' : 'b'; phase = 'over' }
        } else if (now[side] === half && now[other(side)] < half) phase = 'interval'
      }
      continue
    }
    if (e.kind === 'period_start') {
      period = e.period; open = true; run = at; stoppage = 0; phase = 'playing'; now.a = 0; now.b = 0; const half = r.halfMinutes * 60
      if (engine === 'football') seconds = [0, 0, half, 2 * half, 2 * half + 900, 2 * half + 1800][period]
      if (engine === 'football' && period === 5) { run = null; phase = 'penalties' }
    } else if (e.kind === 'period_end') {
      hold(at); open = false; phase = engine === 'football' && [2, 4, 5].includes(period) ? 'over' : 'break'
      if (engine === 'generic') { sets.push({ ...now }); if (r.bySets && now.a !== now.b) score[now.a > now.b ? 'a' : 'b']++ }
    } else if (e.kind === 'clock_pause') hold(at)
    else if (e.kind === 'clock_resume') { if (run === null && open && phase !== 'penalties') run = at }
    else if (e.kind === 'stoppage') stoppage = e.value
    else if (['goal', 'penalty', 'own_goal'].includes(e.kind) && side) {
      if (e.kind === 'own_goal') side = other(side)
      if (phase === 'penalties') shots[side]++; else score[side]++
    } else if (e.kind === 'point' && side) { now[side] += e.value; if (!r.bySets) score[side] += e.value }
  }
  const clock = { startedAt: run === null ? null : new Date(run).toISOString(), seconds, stoppage }
  if (engine === 'badminton') {
    if (period > 0 && !rest) sets.push({ ...now }); const between = rest && !winner
    return { score, sets, phase, period, clock, state: { a: between ? 0 : now.a, b: between ? 0 : now.b, server, winner, game: period + (between ? 1 : 0) } }
  }
  if (engine === 'football') return { score, sets: [], phase, period, clock, state: period === 5 ? { shootout: shots } : {} }
  if (open) sets.push({ ...now })
  return { score, sets, phase, period, clock, state: { a: now.a, b: now.b } }
}

export const elapsed = (clock: Projection['clock'], now: number) => clock.seconds + (clock.startedAt ? Math.max(0, Math.floor((now - new Date(clock.startedAt).getTime()) / 1000)) : 0)

/** One point away from the game, and whether that game would also win the match. */
export function pointAway(m: Pick<LiveSummary, 'engine' | 'rules' | 'state' | 'score' | 'phase'>): { side: Side; match: boolean } | null {
  if (m.engine !== 'badminton' || m.phase === 'over' || m.phase === 'game_break') return null
  const { a = 0, b = 0 } = m.state as { a: number; b: number }; const side: Side = a >= b ? 'a' : 'b'; const top = Math.max(a, b) + 1; const low = Math.min(a, b)
  if (!((top >= m.rules.gamePoints && top - low >= 2) || top >= m.rules.pointCap)) return null
  return { side, match: m.score[side] + 1 > Math.floor(m.rules.bestOf / 2) }
}
