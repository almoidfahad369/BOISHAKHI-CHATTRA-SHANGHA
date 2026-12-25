import 'server-only'
import { can } from '@/lib/auth'
import { ApiError, createApi, one, page, text, type Ctx, type Handler } from '@/lib/bpl/api'
import { getAudit, rows } from '@/lib/bpl/data'
import * as s from '@/lib/bpl/schemas'
import type { Row } from '@/lib/utils'
import * as l from './schemas'

/** Sessions belong to a BPL season or a tournament. Both use the same functions, so both follow the same rules. */
export function lotteryRoutes(prefix: string, scope: (c: Ctx) => Promise<{ p_season: string | null; p_tournament: string | null }>): Record<string, Handler> {
  /** Watching is for every bpl.view admin; running the draw is for the Super Admin alone. */
  const run = (fn: (c: Ctx) => Promise<unknown>): Handler => async (c) => {
    if (!can(c.access, 'lottery.manage')) throw new ApiError('FORBIDDEN')
    return fn(c)
  }
  return {
    [`GET ${prefix}/sessions`]: async (c) => c.rpc('lottery_view', await scope(c)),
    [`GET ${prefix}/sessions/:id`]: (c) => c.rpc('lottery_view_session', { p_session: c.id }),
    [`POST ${prefix}/sessions`]: run(async (c) => ({ id: await c.rpc('lottery_create', { ...(await scope(c)), p_override: (await c.body(l.createLottery)).override ?? null }) })),
    [`POST ${prefix}/sessions/:id/setup`]: run(async (c) => c.rpc('lottery_setup', { p_session: c.id, p_min: (await c.body(l.setupLottery)).min })),
    [`POST ${prefix}/sessions/:id/start`]: run((c) => c.rpc('lottery_start', { p_session: c.id })),
    [`POST ${prefix}/sessions/:id/reveal`]: run(async (c) => { const v = await c.body(l.reveal); return c.rpc('lottery_reveal', { p_session: c.id, p_count: v.count, p_key: v.key ?? null }) }),
    [`POST ${prefix}/sessions/:id/pause`]: run((c) => c.rpc('lottery_pause', { p_session: c.id })),
    [`POST ${prefix}/sessions/:id/resume`]: run((c) => c.rpc('lottery_resume', { p_session: c.id })),
    [`POST ${prefix}/sessions/:id/confirm`]: run(async (c) => ({ players: await c.rpc('lottery_confirm', { p_session: c.id }) })),
    /** The same thing under the name the stage screen uses. */
    [`POST ${prefix}/sessions/:id/finalize`]: run(async (c) => ({ players: await c.rpc('lottery_confirm', { p_session: c.id }) })),
    [`POST ${prefix}/sessions/:id/reset`]: run(async (c) => { const v = await c.body(l.resetLottery); return c.rpc('lottery_reset', { p_session: c.id, p_reason: v.reason, p_phrase: v.phrase }) }),
    [`PATCH ${prefix}/assignments/:id`]: run(async (c) => { const v = await c.body(l.moveDraw); return c.rpc('lottery_move', { p_assignment: c.id, p_team: v.team_id, p_reason: v.reason }) }),
    [`POST ${prefix}/sessions/:id/assignments`]: run(async (c) => { const v = await c.body(l.addDraw); return c.rpc('lottery_add', { p_session: c.id, p_player: v.player_id, p_team: v.team_id, p_reason: v.reason }) }),
    [`DELETE ${prefix}/assignments/:id`]: run(async (c) => c.rpc('lottery_remove', { p_assignment: c.id, p_reason: (await c.body(l.removeDraw)).reason })),
    /** Removes the record of the session for good. The history of the session stays in the audit. */
    [`DELETE ${prefix}/sessions/:id`]: run(async (c) => c.rpc('bpl_delete', { p_table: 'session', p_id: c.id, p_reason: (await c.body(l.removeDraw)).reason })),
  }
}
const inTournament = async (c: Ctx) => { const id = c.query.get('tournament') ?? ''; one(await c.client.from('tournaments').select('id').eq('id', id)); return { p_season: null, p_tournament: id } }
export const tournamentAdminApi = createApi('/api/admin/tournaments', lotteryRoutes('lottery', inTournament))

/** One address for both kinds of match. The caller needs the permission of the side the match belongs to; the database checks it again. */
export async function matchScope(c: Ctx): Promise<'bpl' | 'tournament'> {
  const bpl = rows(await c.client.from('bpl_matches').select('id').eq('id', c.id).limit(1)).length > 0
  if (!bpl) one(await c.client.from('matches').select('id').eq('id', c.id))
  return bpl ? 'bpl' : 'tournament'
}
const setLock = (locked: boolean): Handler => async (c) => { const v = await c.body(s.lock.pick({ reason: true })); return c.rpc((await matchScope(c)) === 'bpl' ? 'bpl_lock_match' : 'lock_match', { p_match: c.id, p_locked: locked, p_reason: v.reason }) }
export const matchAdminApi = createApi('/api/admin/matches', {
  'POST :id/lock': setLock(true),
  'POST :id/unlock': setLock(false),
  'POST :id/result': async (c) => (await matchScope(c)) === 'bpl' ? c.rpc('bpl_declare_result', { p_match: c.id, p: await c.body(s.result) }) : c.rpc('match_finish', { p_match: c.id, p: await c.body(l.finish) }),
  'POST :id/scorer': async (c) => { const v = await c.body(s.assign); return c.rpc((await matchScope(c)) === 'bpl' ? 'bpl_assign_scorer' : 'assign_match_scorer', { p_match: c.id, p_user: v.user_id, p_level: v.level }) },
})

/** scope=bpl or tournaments. Each side sees its own trail; row level security decides what is readable. */
export async function auditLogs(c: Ctx): Promise<{ total: number; rows: Row[] }> {
  if (c.query.get('scope') !== 'tournaments') { if (!can(c.access, 'bpl.manage', 'audit.view')) throw new ApiError('FORBIDDEN'); return getAudit({ action: text(c.query, 'action'), match: text(c.query, 'match'), who: text(c.query, 'who'), from: text(c.query, 'from'), to: text(c.query, 'to'), page: page(c.query) }) }
  if (!can(c.access, 'tournaments.manage', 'audit.view')) throw new ApiError('FORBIDDEN')
  const at = page(c.query); let q = c.client.from('score_audit').select('*', { count: 'exact' })
  for (const [key, column] of [['match', 'match_id'], ['tournament', 'tournament_id'], ['who', 'changed_by']]) { const v = c.query.get(key); if (v && /^[0-9a-f-]{36}$/i.test(v)) q = q.eq(column, v) }
  const result = await q.order('id', { ascending: false }).range((at - 1) * 40, at * 40 - 1); return { total: result.count ?? 0, rows: rows(result) }
}
export const auditApi = createApi('/api/admin/audit-logs', { 'GET ': auditLogs })
