import { scorecard } from '@/lib/bpl/scorecard'
import type { Row } from '@/lib/utils'

/** One match, in the shape every public screen reads: BPL and tournaments, all sports, no member data. */
export type Name = { bn: string; en: string }
export type Side = 'a' | 'b'
export type LiveTeam = Name & { id: string; short: string; color: string; logo: string | null }
export type LiveStatus = 'scheduled' | 'live' | 'innings_break' | 'completed' | 'abandoned'
export type LiveSummary = {
  id: string; slug: string; scope: 'bpl' | 'tournament'; sport: string; engine: 'cricket' | 'football' | 'badminton' | 'generic'; status: LiveStatus
  competition: Name & { id: string }; season: Name | null; seasonId: string | null; stage: string; matchNo: number; venue: Name; officials: string; at: string | null; startedAt: string | null
  a: LiveTeam | null; b: LiveTeam | null; winner: Side | null; result: { type: string; margin: number | null; revised: boolean } | null; toss: { side: Side; decision: string | null } | null; mom: Name | null
  innings: { side: Side; runs: number; wickets: number; balls: number; target: number | null; overs: number }[]
  score: { a: number; b: number }; sets: { a: number; b: number }[]; phase: string; period: number; state: Row; clock: { startedAt: string | null; seconds: number; stoppage: number }; rules: { halfMinutes: number; gamePoints: number; pointCap: number; bestOf: number; bySets: boolean }
}
export type LivePlayer = Name & { id: string; team: string; jersey: number | null; captain: boolean; keeper: boolean; role: string }
export type LiveBall = { id: string; innings: number; over: number; ball: number; bat: string; bowl: string; runs: number; extra: string | null; extras: number; wicket: string | null; out: string | null; fielder: string | null }
export type LiveCard = { number: number; side: Side; runs: number; wickets: number; balls: number; oversLimit: number; target: number | null; revised: boolean; closed: boolean; striker: string | null; nonStriker: string | null; bowler: string | null; extras: Record<string, number>; batting: Row[]; bowling: Row[]; fall: Row[]; worm: { over: number; runs: number; wickets: number }[]; partnership: { runs: number; balls: number }; crr: number; rrr: number | null; need: { runs: number; balls: number } | null }
export type LiveEvent = { id: number; kind: string; side: Side | null; player: string | null; other: string | null; minute: number; period: number; value: number; at: string }
export type LiveView = LiveSummary & { players: LivePlayer[]; cards: LiveCard[]; balls: LiveBall[]; events: LiveEvent[] }

const names = (bn: unknown, en: unknown): Name => ({ bn: String(bn ?? ''), en: String(en || bn || '') })
const sideOf = (m: Row, team: string | null | undefined): Side | null => (!team ? null : team === m.team_a_id ? 'a' : team === m.team_b_id ? 'b' : null)
/** Second innings not started yet, or half time: the match is live, but nobody is playing. */
const inBreak = (engine: string, m: Row, innings: Row[]) => m.status === 'live' && (engine === 'cricket' ? innings.length === 1 && !!innings[0].closed : m.phase === 'break' || m.phase === 'game_break')

export function bplSummary(m: Row): LiveSummary {
  const team = (s: Side): LiveTeam | null => (m[`team_${s}_id`] ? { ...names(m[`${s}_name`], m[`${s}_name_en`]), id: m[`team_${s}_id`], short: m[`${s}_short`] ?? '', color: m[`${s}_color`] ?? '#0B6E2E', logo: m[`${s}_logo`] ?? null } : null)
  const innings = (m.innings ?? []) as Row[]; const r = m.result_json as Row | null; const toss = m.toss_info_json as Row | null
  return {
    id: m.id, slug: m.public_slug, scope: 'bpl', sport: 'cricket', engine: 'cricket', status: inBreak('cricket', m, innings) ? 'innings_break' : m.status === 'locked' ? 'completed' : m.status,
    competition: { ...names(m.tournament_name, m.tournament_name_en), id: m.tournament_id }, season: names(m.season_name, m.season_name_en), seasonId: m.season_id, stage: m.stage, matchNo: m.match_no, venue: names(m.venue, m.venue), officials: '', at: m.match_datetime, startedAt: m.started_at ?? null,
    a: team('a'), b: team('b'), winner: sideOf(m, m.winner_team_id ?? r?.winner_team_id), result: r?.type ? { type: r.type, margin: r.margin ?? null, revised: !!r.revised } : null,
    toss: toss?.winner_team_id ? { side: sideOf(m, toss.winner_team_id) ?? 'a', decision: toss.decision ?? null } : null, mom: m.mom_bn ? names(m.mom_bn, m.mom_en) : null,
    innings: innings.map((i) => ({ side: sideOf(m, i.team_id) ?? 'a', runs: i.runs, wickets: i.wickets, balls: i.balls, target: i.target, overs: i.overs })),
    score: { a: 0, b: 0 }, sets: [], phase: '', period: 0, state: {}, clock: { startedAt: null, seconds: 0, stoppage: 0 }, rules: { halfMinutes: 45, gamePoints: 21, pointCap: 30, bestOf: 3, bySets: false },
  }
}

export function matchSummary(m: Row): LiveSummary {
  const team = (s: Side): LiveTeam | null => (m[`team_${s}_id`] ? { ...names(m[`${s}_bn`], m[`${s}_en`]), id: m[`team_${s}_id`], short: m[`${s}_short`] ?? '', color: m[`${s}_color`] ?? '#0B6E2E', logo: m[`${s}_logo`] ?? null } : null)
  const innings = (m.innings ?? []) as Row[]
  return {
    id: m.id, slug: m.public_slug, scope: 'tournament', sport: m.sport_key, engine: m.engine, status: inBreak(m.engine, m, innings) ? 'innings_break' : m.status,
    competition: { ...names(m.tournament_bn, m.tournament_en), id: m.tournament_id }, season: null, seasonId: null, stage: m.stage, matchNo: m.match_no, venue: names(m.venue_bn, m.venue_en), officials: m.officials ?? '', at: m.scheduled_at, startedAt: m.started_at,
    a: team('a'), b: team('b'), winner: sideOf(m, m.winner_team_id), result: m.result_type ? { type: m.result_type, margin: m.result_margin ?? null, revised: false } : null,
    toss: m.toss_winner_id ? { side: sideOf(m, m.toss_winner_id) ?? 'a', decision: m.toss_decision } : null, mom: m.mom_bn ? names(m.mom_bn, m.mom_en) : null,
    innings: innings.map((i) => ({ side: sideOf(m, i.team_id) ?? 'a', runs: i.runs, wickets: i.wickets, balls: i.balls, target: i.target, overs: i.overs })),
    score: { a: m.score_a, b: m.score_b }, sets: m.sets ?? [], phase: m.phase ?? '', period: m.period ?? 0, state: m.live_state ?? {}, clock: { startedAt: m.clock_started_at ?? null, seconds: m.clock_seconds ?? 0, stoppage: m.stoppage_minutes ?? 0 },
    rules: { halfMinutes: m.half_minutes, gamePoints: m.game_points, pointCap: m.point_cap, bestOf: m.best_of, bySets: m.score_by_sets },
  }
}

/** The older cricket tables use other column names. From here on both read the same. */
export const asBplInnings = (i: Row): Row => ({ ...i, total_runs: i.runs, extras_json: null, is_revised: false })
export const asBplBall = (b: Row): Row => ({ ...b, batsman_id: b.striker_id, runs: b.runs_bat, extra_runs: b.runs_extra })

const legal = (b: Row) => !b.extra_type || b.extra_type === 'bye' || b.extra_type === 'legbye'
export function buildCard(m: Row, i: Row, balls: Row[]): LiveCard {
  const card = scorecard(i, balls); const worm: LiveCard['worm'] = [{ over: 0, runs: 0, wickets: 0 }]; let runs = 0; let wickets = 0; let count = 0
  const extras: Record<string, number> = { wide: 0, noball: 0, bye: 0, legbye: 0 }; const stand = { runs: 0, balls: 0 }
  for (const b of balls) {
    runs += b.runs + b.extra_runs; if (b.extra_type in extras) extras[b.extra_type] += b.extra_runs
    stand.runs += b.runs + b.extra_runs; if (legal(b)) stand.balls++
    if (b.wicket_type) { if (b.wicket_type !== 'retired_hurt') wickets++; stand.runs = 0; stand.balls = 0 }
    if (legal(b) && ++count % 6 === 0) worm.push({ over: count / 6, runs, wickets })
  }
  if (count % 6) worm.push({ over: Math.round((count / 6) * 100) / 100, runs, wickets })
  const left = i.overs_limit * 6 - i.legal_balls; const need = i.target && !i.is_closed ? { runs: Math.max(0, i.target - i.total_runs), balls: left } : null
  return {
    number: i.number, side: sideOf(m, i.batting_team_id) ?? 'a', runs: i.total_runs, wickets: i.wickets, balls: i.legal_balls, oversLimit: i.overs_limit, target: i.target, revised: !!i.is_revised, closed: i.is_closed,
    striker: i.striker_id, nonStriker: i.non_striker_id, bowler: i.bowler_id, extras, ...card, worm, partnership: stand,
    crr: i.legal_balls ? (i.total_runs * 6) / i.legal_balls : 0, rrr: need && need.balls > 0 ? (need.runs * 6) / need.balls : null, need,
  }
}
const ballView = (i: Row) => (b: Row): LiveBall => ({ id: String(b.id), innings: i.number, over: b.over_no, ball: b.ball_no, bat: b.batsman_id, bowl: b.bowler_id, runs: b.runs, extra: b.extra_type, extras: b.extra_runs, wicket: b.wicket_type, out: b.dismissed_id, fielder: b.fielder_id })

export function cricketView(summary: LiveSummary, m: Row, innings: Row[], balls: Row[], players: Row[], captain: (p: Row) => boolean): LiveView {
  const cards = innings.map((i) => buildCard(m, i, balls.filter((b) => b.innings_id === i.id)))
  return {
    ...summary, status: m.status === 'live' && innings.length === 1 && innings[0].is_closed ? 'innings_break' : summary.status === 'innings_break' ? 'live' : summary.status, cards, events: [],
    balls: innings.flatMap((i) => balls.filter((b) => b.innings_id === i.id).map(ballView(i))).slice(-60), players: players.map((p) => playerView(p, captain(p))),
  }
}
export const playerView = (p: Row, captain: boolean): LivePlayer => ({ ...names(p.name_bn, p.name_en), id: p.id, team: p.team_id, jersey: p.jersey_no ?? null, captain, keeper: !!p.is_wicketkeeper || (p.playing_role ?? p.role) === 'wicket_keeper', role: p.playing_role ?? p.role })
export const eventView = (m: Row) => (e: Row): LiveEvent => ({ id: e.id, kind: e.kind, side: sideOf(m, e.team_id), player: e.player_id, other: e.assist_id, minute: e.minute, period: e.period, value: e.value, at: e.occurred_at })

// ---------- the lottery, as everyone sees it ----------
export type LotteryTeam = { id: string; name_bn: string; name_en: string; short_name: string; color: string; logo_url: string | null; size: number; cap: number }
export type LotteryPick = { draw_no: number; category: string | null; name_bn: string; name_en: string; role: string; photo: string | null; team_id: string }
export type LotteryPublic = { id: string; status: string; started_at: string | null; pool_size: number; min_per_category: number; competition: Name | null; teams: LotteryTeam[]; picks: LotteryPick[] }
