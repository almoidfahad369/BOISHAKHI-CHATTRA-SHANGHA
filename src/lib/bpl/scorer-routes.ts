import 'server-only'
import { can } from '@/lib/auth'
import { ApiError, createApi, type Handler } from './api'
import { getMatch, getScoringMatches, getSeason } from './data'
import * as s from './schemas'
import { getOwnMatches, getScorerView } from '@/lib/live/scorer'
import { matchScope } from '@/lib/live/admin-routes'
import * as l from '@/lib/live/schemas'

/** Which match a scorer may write to is decided inside each database function, in the same transaction as the write. */
const routes: Record<string, Handler> = {
  'GET matches': async (c) => [...(await getScoringMatches(c.access!.id, can(c.access, 'bpl.manage'), (await getSeason(c.query.get('season')))?.id ?? null)).map((m) => ({ ...m, scope: 'bpl' })), ...(await getOwnMatches(c.access!)).map((m) => ({ ...m, scope: 'tournament' }))],
  'GET matches/:id': async (c) => {
    if ((await matchScope(c)) === 'tournament') { const view = await getScorerView(c.id); if (!view) throw new ApiError('FORBIDDEN'); return view }
    const level = await c.rpc<string | null>('bpl_match_level', { p_match: c.id }); if (!level) throw new ApiError('FORBIDDEN')
    return { level, ...(await getMatch(c.id)) }
  },
  'POST matches/:id/start': async (c) => {
    if ((await matchScope(c)) === 'tournament') { const v = await c.body(s.toss.partial()); return c.rpc('start_match', { p_match: c.id, p_toss_winner: v.winner_team_id ?? null, p_decision: v.decision ?? null }) }
    const v = await c.body(s.toss); return c.rpc('bpl_start_match', { p_match: c.id, p_toss_winner: v.winner_team_id, p_decision: v.decision })
  },
  // One address for every sport: a ball for BPL, an event for football, badminton and the others.
  'POST matches/:id/events': async (c) => (await matchScope(c)) === 'bpl' ? c.rpc('bpl_record_ball', { p_match: c.id, p: await c.body(s.ball) }) : c.rpc('match_record_event', { p_match: c.id, p: await c.body(l.event) }),
  'POST matches/:id/end-period': async (c) => c.rpc('match_record_event', { p_match: c.id, p: { ...(await c.body(l.event.pick({ client_uuid: true, at: true }))), kind: 'period_end' } }),
  'POST matches/:id/result': async (c) => c.rpc('match_finish', { p_match: c.id, p: await c.body(l.finish) }),
  'POST matches/:id/innings': async (c) => { const v = await c.body(s.innings); return c.rpc('bpl_start_innings', { p_match: c.id, p_batting: v.batting_team_id, p_striker: v.striker_id, p_non_striker: v.non_striker_id, p_bowler: v.bowler_id }) },
  'POST matches/:id/balls': async (c) => c.rpc('bpl_record_ball', { p_match: c.id, p: await c.body(s.ball) }),
  'POST matches/:id/crease': async (c) => { const v = await c.body(s.crease); return c.rpc('bpl_set_crease', { p_match: c.id, p_striker: v.striker_id ?? null, p_non_striker: v.non_striker_id ?? null, p_bowler: v.bowler_id ?? null }) },
  'POST matches/:id/undo': async (c) => c.rpc((await matchScope(c)) === 'bpl' ? 'bpl_undo_ball' : 'match_undo_event', { p_match: c.id, p_reason: (await c.body(s.lock.pick({ reason: true }))).reason }),
  'POST matches/:id/end-over': async (c) => c.rpc('bpl_end_over', { p_match: c.id, p_next_bowler: (await c.body(s.crease)).bowler_id ?? null }),
  'POST matches/:id/end-innings': async (c) => c.rpc('bpl_end_innings', { p_match: c.id, p_reason: (await c.body(s.lock.pick({ reason: true }))).reason }),
}
export const scorerApi = createApi('/api/scorer', routes)
