import 'server-only'
import { adminDb } from '@/lib/supabase/server'
import { ApiError, createApi, one, page, text, type Ctx, type Handler } from './api'
import { BOARDS, getApplications, getAudit, getLeaders, getMatch, getMatches, getPlayers, getPoints, getScorers, getSeasons, getSettings, getTeams, getTournaments, rows, type Board } from './data'
import { exportFile } from './export'
import { planFixtures } from './fixtures'
import * as s from './schemas'
import { lotteryRoutes } from '@/lib/live/admin-routes'
import * as l from '@/lib/live/schemas'

const review = (approve: boolean): Handler => async (c) => c.rpc('bpl_review_applications', { p_ids: [c.id], p_approve: approve, p_reason: approve ? null : (await c.body(s.lock.pick({ reason: true }))).reason })
export const board = (q: URLSearchParams): Board => { const v = q.get('board') ?? 'runs'; if (!Object.hasOwn(BOARDS, v)) throw new ApiError('INVALID_INPUT'); return v as Board }
const update = async (c: Ctx, table: string, values: object) => one(await c.client.from(table).update(values).eq('id', c.id).select('*'))

const routes: Record<string, Handler> = {
  'GET overview': async (c) => c.rpc('bpl_overview', { p_season: (await c.season()).id }),

  'GET seasons': () => getSeasons(),
  'POST seasons': async (c) => one(await c.client.from('bpl_seasons').insert(await c.body(s.season)).select('*')),
  'PATCH seasons/:id': async (c) => update(c, 'bpl_seasons', await c.body(s.season)),
  'POST seasons/:id/activate': (c) => c.rpc('bpl_activate_season', { p_season: c.id }),
  'POST seasons/:id/archive': (c) => c.rpc('bpl_archive_season', { p_season: c.id, p_archive: true }),
  'POST seasons/:id/restore': (c) => c.rpc('bpl_archive_season', { p_season: c.id, p_archive: false }),
  'POST seasons/:id/awards': async (c) => c.rpc('bpl_save_awards', { p_season: c.id, p: await c.body(s.awards) }),

  'GET applications': async (c) => getApplications((await c.season()).id, { status: text(c.query, 'status'), role: text(c.query, 'role'), area: text(c.query, 'area'), q: text(c.query, 'q'), page: page(c.query) }),
  'PATCH applications/:id': async (c) => update(c, 'bpl_applications', await c.body(s.application)),
  'POST applications/:id/approve': review(true),
  'POST applications/:id/reject': review(false),
  'POST applications/bulk/approve': async (c) => c.rpc('bpl_review_applications', { p_ids: (await c.body(s.ids)).ids, p_approve: true }),
  'POST applications/bulk/reject': async (c) => { const v = await c.body(s.ids.extend({ reason: s.reason })); return c.rpc('bpl_review_applications', { p_ids: v.ids, p_approve: false, p_reason: v.reason }) },

  'GET teams': async (c) => getTeams((await c.season()).id),
  'POST teams': async (c) => { const values = await c.body(s.team.omit({ captain_player_id: true })); return one(await c.client.from('bpl_teams').insert({ ...values, season_id: (await c.season()).id }).select('*')) },
  'PATCH teams/:id': async (c) => update(c, 'bpl_teams', await c.body(s.team)),
  'DELETE teams/:id': (c) => c.rpc('bpl_remove_team', { p_team: c.id }),

  'GET players': async (c) => getPlayers((await c.season()).id),
  'POST players': async (c) => { const v = await c.body(s.newPlayer); return { id: await c.rpc('bpl_add_player', { p_season: (await c.season()).id, p_member: v.member_id, p_role: v.playing_role, p_team: v.team_id ?? null }) } },
  'DELETE players/:id': async (c) => ({ result: await c.rpc('bpl_remove_player', { p_player: c.id, p_reason: (await c.body(s.lock.pick({ reason: true }))).reason }) }),
  'PATCH players/:id': async (c) => update(c, 'bpl_players', await c.body(s.player)),

  'GET tournaments': async (c) => getTournaments((await c.season()).id),
  'POST tournaments': async (c) => { const { slot_minutes, ...v } = await c.body(s.tournament); return one(await c.client.from('bpl_tournaments').insert({ ...v, season_id: (await c.season()).id, settings_json: { slot_minutes } }).select('*')) },
  'PATCH tournaments/:id': async (c) => {
    const { slot_minutes, ...v } = await c.body(s.tournament); const now = one(await c.client.from('bpl_tournaments').select('*').eq('id', c.id))
    if (now.format !== v.format && rows(await c.client.from('bpl_matches').select('id').eq('tournament_id', c.id).limit(1)).length) throw new ApiError('FIXTURES_EXIST')
    return update(c, 'bpl_tournaments', { ...v, settings_json: { ...now.settings_json, slot_minutes } })
  },
  'DELETE tournaments/:id': async (c) => { one(await c.client.from('bpl_tournaments').delete().eq('id', c.id).select('id')) },
  'POST tournaments/:id/generate-fixtures': async (c) => {
    const v = await c.body(s.fixtures); const tour = one(await c.client.from('bpl_tournaments').select('*').eq('id', c.id))
    const teams = await getTeams(tour.season_id); if (v.team_ids.some((x) => !teams.some((y) => y.id === x))) throw new ApiError('TEAM_MISMATCH')
    const others = rows(await c.client.from('bpl_matches').select('*').in('status', ['scheduled', 'live']).neq('tournament_id', c.id).not('match_datetime', 'is', null).limit(1000))
    const list = planFixtures({ format: tour.format, teams: v.team_ids, legs: v.legs === 2 ? 2 : 1, groups: v.groups, qualifiers: v.qualifiers, startDate: v.start_date, time: v.time, perDay: v.per_day, gapMinutes: v.gap_minutes, slotMinutes: tour.settings_json.slot_minutes ?? 180, venues: v.venues,
      busy: others.map((m) => ({ venue: m.venue, teams: [m.team_a_id, m.team_b_id], at: m.match_datetime })) })
    return c.rpc('bpl_save_fixtures', { p_tournament: c.id, p_rows: list, p_replace: v.replace })
  },

  'GET matches': async (c) => getMatches((await c.season()).id, { status: text(c.query, 'status')?.split(','), tournament: text(c.query, 'tournament') }),
  'POST matches': async (c) => {
    const v = await c.body(s.match); const last = rows(await c.client.from('bpl_matches').select('match_no').eq('tournament_id', v.tournament_id).order('match_no', { ascending: false }).limit(1))[0]
    return one(await c.client.from('bpl_matches').insert({ ...v, group_name: v.stage === 'group' ? v.group_name ?? 'A' : null, match_no: (last?.match_no ?? 0) + 1 }).select('*'))
  },
  'GET matches/:id': async (c) => (await getMatch(c.id)) ?? Promise.reject(new ApiError('NOT_FOUND')),
  'PATCH matches/:id': async (c) => update(c, 'bpl_matches', await c.body(s.matchEdit)),
  'DELETE matches/:id': async (c) => { one(await c.client.from('bpl_matches').delete().eq('id', c.id).select('id')) },
  'POST matches/:id/lock': async (c) => { const v = await c.body(s.lock); return c.rpc('bpl_lock_match', { p_match: c.id, p_locked: v.locked, p_reason: v.reason }) },
  'POST matches/:id/result': async (c) => c.rpc('bpl_declare_result', { p_match: c.id, p: await c.body(s.result) }),
  'POST matches/:id/scorer': async (c) => { const v = await c.body(s.assign); return c.rpc('bpl_assign_scorer', { p_match: c.id, p_user: v.user_id, p_level: v.level }) },
  'POST matches/:id/target': async (c) => { const v = await c.body(s.target); return c.rpc('bpl_revise_target', { p_match: c.id, p_overs: v.overs, p_target: v.target, p_reason: v.reason }) },
  'PATCH balls/:id': async (c) => { const v = await c.body(s.correction); return c.rpc('bpl_correct_ball', { p_ball: c.id, p_runs: v.runs, p_extra_type: v.extra_type ?? null, p_extra_runs: v.extra_runs, p_reason: v.reason }) },

  'GET points-table': async (c) => getPoints((await c.season()).id),
  'POST points-table/recalculate': async (c) => c.rpc('bpl_recalculate', { p_season: (await c.season()).id }),
  'PATCH points-table/:id': async (c) => { const { reason, ...v } = await c.body(s.points); return c.rpc('bpl_override_points', { p_row: c.id, p: v, p_reason: reason }) },
  'DELETE points-table/:id': async (c) => c.rpc('bpl_clear_override', { p_row: c.id, p_reason: (await c.body(s.lock.pick({ reason: true }))).reason }),
  'GET stats/leaders': async (c) => getLeaders((await c.season()).id, board(c.query), { team: text(c.query, 'team'), role: text(c.query, 'role') }),

  'GET scorers': () => getScorers(),
  'POST scorers': async (c) => {
    const v = await c.body(s.scorer); let user = 'user_id' in v ? v.user_id : ''
    if (!('user_id' in v)) {
      const { data, error } = await adminDb().auth.admin.createUser({ email: v.email, password: v.password, email_confirm: true, user_metadata: { full_name: v.name, contact_email: v.email } })
      if (error || !data.user) throw error?.code === 'email_exists' ? new ApiError('EMAIL_EXISTS') : error ?? new Error('No user returned')
      user = data.user.id
    }
    await c.rpc('bpl_enrol_scorer', { p_user: user }); return { user_id: user }
  },
  'DELETE scorers/:id': async (c) => c.rpc('bpl_revoke_scorer', { p_user: c.id, p_reason: (await c.body(s.lock.pick({ reason: true }))).reason }),

  'GET settings': async (c) => getSettings((await c.season()).id),
  'PATCH settings': async (c) => one(await c.client.from('bpl_settings').update(await c.body(s.settings)).eq('season_id', (await c.season()).id).select('*')),
  'GET audit-logs': (c) => getAudit({ action: text(c.query, 'action'), match: text(c.query, 'match'), who: text(c.query, 'who'), from: text(c.query, 'from'), to: text(c.query, 'to'), page: page(c.query) }),
  'GET export/*': (c) => exportFile(c),
  ...lotteryRoutes('lottery', async (c) => ({ p_season: (await c.season()).id, p_tournament: null })),
  // The categories of a season: every player gets one, and every team gets one from each.
  'POST lottery/categories': async (c) => { const v = await c.body(l.saveCategories); return { count: await c.rpc('bpl_category_save', { p_season: (await c.season()).id, p_items: v.items }) } },
  'POST lottery/categories/assign': async (c) => { const v = await c.body(l.assignCategories); return { count: await c.rpc('bpl_category_assign', { p_season: (await c.season()).id, p_player_ids: v.player_ids, p_category_id: v.category_id ?? null }) } },
}
export const adminApi = createApi('/api/admin/bpl', routes)
