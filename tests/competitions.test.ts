import { createHash } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { asRole, createAuthUser, createDatabase } from '../supabase/local/engine.mjs'

type Row = Record<string, any>
let db: any
const ids: Record<string, string> = {}
const as = (who: string | null, sql: string, args: unknown[] = []): Promise<Row[]> =>
  asRole(db, who ? 'authenticated' : 'anon', who ? ids[who] : null, async (tx: any) => (await tx.query(sql, args)).rows)
const raw = async (sql: string, args: unknown[] = []): Promise<Row[]> => (await db.query(sql, args)).rows
const uuid = () => crypto.randomUUID()

async function user(key: string, role?: string) {
  ids[key] = (await createAuthUser(db, { email: `${key}@test.local`, password: 'password1', user_metadata: { full_name: key } })).id
  if (role) await raw('insert into user_roles (user_id, role_id) select $1, id from roles where key = $2', [ids[key], role])
}
async function member(n: number) {
  const mobile = `017440000${String(n).padStart(2, '0')}`; const key = `m${n}`
  ids[key] = (await createAuthUser(db, { email: `${key}@test.local`, password: 'password1', user_metadata: { full_name: key, mobile } })).id
  const [area] = await raw("select id from areas where name_en = 'Rajpara'")
  const [r] = await asRole(db, 'service_role', null, async (tx: any) => (await tx.query('select submit_membership_application($1::jsonb) as r', [JSON.stringify({ user_id: ids[key], area_id: area.id, full_name_bn: `সদস্য ${n}`, full_name_en: `Member ${n}`, mobile, dob: '2001-04-14', photo_url: 'x.jpg', full_address: 'রাজপাড়া, পূর্বধলা', membership_type: 'both' })])).rows)
  ids[`${key}_id`] = r.r.id; await as('super', 'select verify_member_area($1)', [r.r.id]); await as('super', 'select approve_member($1)', [r.r.id])
}
const send = async (who: string, match: string, e: Row) => (await as(who, 'select match_record_event($1, $2::jsonb) as s', [match, JSON.stringify({ client_uuid: uuid(), ...e })]))[0].s
const undo = async (who: string, match: string, reason = 'ভুল বোতাম') => (await as(who, 'select match_undo_event($1, $2) as s', [match, reason]))[0].s
const finish = async (who: string, match: string, v: Row = {}) => (await as(who, 'select match_finish($1, $2::jsonb) as s', [match, JSON.stringify(v)]))[0].s

async function setUp(sport: string, extra = '', values = '') {
  const [t] = await as('sports', `insert into tournaments (sport_key, name_bn, year, format, status, registration_deadline${extra}) values ('${sport}', 'কাপ', 2026, 'league', 'ongoing', now() - interval '1 day'${values}) returning id`)
  const teams = (await as('sports', "insert into teams (tournament_id, name_bn) select $1, 'দল ' || g from generate_series(1, 2) g returning id", [t.id])).map((r) => r.id as string)
  const players: string[][] = []
  for (const team of teams) players.push((await as('sports', "insert into tournament_players (tournament_id, name_bn, team_id, role, status) select $1, 'খেলোয়াড় ' || g, $2, 'player', 'sold' from generate_series(1, 3) g returning id", [t.id, team])).map((r) => r.id))
  const [m] = await as('sports', 'insert into matches (tournament_id, team_a_id, team_b_id) values ($1, $2, $3) returning id, public_slug', [t.id, ...teams])
  return { t: t.id as string, teams, players, m: m.id as string, slug: m.public_slug as string }
}

beforeAll(async () => {
  db = await createDatabase()
  await user('super', 'super_admin'); await user('sports', 'sports_admin'); await user('bpl', 'bpl_admin'); await user('scorer', 'match_scorer'); await user('other', 'match_scorer'); await user('viewer', 'match_scorer')
  for (let n = 1; n <= 24; n++) await member(n)
}, 120_000)

describe('football', () => {
  let g: Awaited<ReturnType<typeof setUp>>
  it('is scored by the assigned scorer only', async () => {
    g = await setUp('football'); expect(g.slug).toMatch(/^match-[0-9a-f]{10}$/)
    await expect(as('scorer', 'select start_match($1)', [g.m])).rejects.toThrow('FORBIDDEN')
    await expect(as('scorer', "select assign_match_scorer($1, $2, 'primary')", [g.m, ids.scorer])).rejects.toThrow('FORBIDDEN')
    await expect(as('sports', "select assign_match_scorer($1, $2, 'primary')", [g.m, ids.m1])).rejects.toThrow('NOT_A_SCORER')
    await as('sports', "select assign_match_scorer($1, $2, 'primary')", [g.m, ids.other]); await as('sports', "select assign_match_scorer($1, $2, 'primary')", [g.m, ids.scorer]); await as('sports', "select assign_match_scorer($1, $2, 'read_only')", [g.m, ids.viewer])
    expect(await raw("select user_id from match_scorers where level = 'primary'")).toEqual([{ user_id: ids.scorer }])
    await as('scorer', 'select start_match($1)', [g.m])
    for (const who of ['other', 'viewer', 'm1']) await expect(send(who, g.m, { kind: 'period_start' })).rejects.toThrow('FORBIDDEN')
  })

  it('counts goals, own goals and assists once, and refuses impossible events', async () => {
    await expect(send('scorer', g.m, { kind: 'goal', team_id: g.teams[0] })).rejects.toThrow('PERIOD_NOT_STARTED')
    await send('scorer', g.m, { kind: 'period_start' }); const id = uuid()
    const goal = { client_uuid: id, kind: 'goal', team_id: g.teams[0], player_id: g.players[0][0], assist_id: g.players[0][1] }
    await send('scorer', g.m, goal); expect(await send('scorer', g.m, goal)).toMatchObject({ score_a: 1, score_b: 0 })
    expect(await send('scorer', g.m, { kind: 'own_goal', team_id: g.teams[0] })).toMatchObject({ score_a: 1, score_b: 1 })
    await expect(send('scorer', g.m, { kind: 'goal', team_id: g.teams[0], player_id: g.players[1][0] })).rejects.toThrow('PLAYER_NOT_IN_TEAM')
    await expect(send('scorer', g.m, { ...goal, client_uuid: uuid(), assist_id: g.players[0][0] })).rejects.toThrow('SAME_PLAYER')
    await expect(send('scorer', g.m, { kind: 'substitution', team_id: g.teams[0] })).rejects.toThrow('SELECT_PLAYERS')
    await expect(send('scorer', g.m, { kind: 'point', team_id: g.teams[0] })).rejects.toThrow('INVALID_INPUT')
    await expect(send('scorer', g.m, { kind: 'period_start' })).rejects.toThrow('PERIOD_OPEN')
    expect((await as(null, 'select goals, assists from player_stats where player_id = any($1) order by goals desc', [g.players[0].slice(0, 2)]))).toEqual([{ goals: 1, assists: 0 }, { goals: 0, assists: 1 }])
  })

  it('keeps cancelled events, and nobody can rewrite the log', async () => {
    await expect(undo('scorer', g.m, '')).rejects.toThrow('REASON_REQUIRED')
    expect(await undo('scorer', g.m)).toMatchObject({ score_a: 1, score_b: 0 })
    expect(await raw("select kind from match_events where match_id = $1 order by id", [g.m])).toEqual(['period_start', 'goal', 'own_goal', 'revision'].map((kind) => ({ kind })))
    await expect(raw("update match_events set kind = 'goal' where kind = 'own_goal'")).rejects.toThrow('APPEND_ONLY'); await expect(raw('delete from match_events')).rejects.toThrow('APPEND_ONLY')
    await expect(as('sports', 'delete from match_events')).rejects.toThrow('permission denied'); await expect(as('sports', 'update matches set score_a = 9')).rejects.toThrow('permission denied')
    expect((await as('sports', "select reason, changed_by from score_audit where action = 'event_undo'"))[0]).toEqual({ reason: 'ভুল বোতাম', changed_by: ids.scorer })
    expect(await as('scorer', 'select id from score_audit')).toHaveLength(0); await expect(as(null, 'select id from score_audit')).rejects.toThrow('permission denied')
  })

  it('runs the clock from the times on the phone and stops when locked', async () => {
    await raw("update matches set started_at = now() - interval '2 hours' where id = $1", [g.m])
    const later = await setUp('football'); await as('sports', 'select start_match($1)', [later.m]); await raw("update matches set started_at = now() - interval '2 hours' where id = $1", [later.m])
    const at = (min: number) => new Date(Date.now() - min * 60_000).toISOString()
    await send('sports', later.m, { kind: 'period_start', at: at(100) }); await send('sports', later.m, { kind: 'clock_pause', at: at(90) }); await send('sports', later.m, { kind: 'clock_resume', at: at(85) })
    expect(await send('sports', later.m, { kind: 'period_end', at: at(55) })).toMatchObject({ clock_seconds: 2400, clock_started_at: null, phase: 'break' })
    await send('sports', later.m, { kind: 'period_start', at: at(40) }); await send('sports', later.m, { kind: 'goal', team_id: later.teams[1], at: at(30) })
    expect((await raw("select minute from match_events where match_id = $1 and kind = 'goal'", [later.m]))[0].minute).toBe(56)
    await expect(as('scorer', "select lock_match($1, true, 'জরুরি কারণ')", [g.m])).rejects.toThrow('FORBIDDEN')
    await as('sports', "select lock_match($1, true, 'জরুরি কারণ')", [g.m])
    await expect(send('scorer', g.m, { kind: 'yellow', team_id: g.teams[0] })).rejects.toThrow('MATCH_LOCKED'); await expect(undo('sports', g.m)).rejects.toThrow('MATCH_LOCKED')
    await as('sports', "select lock_match($1, false, 'সমস্যা মিটেছে')", [g.m])
  })

  it('declares a result only at full time, then fills the points table; a shoot-out decides a level match', async () => {
    await expect(finish('scorer', g.m)).rejects.toThrow('MATCH_NOT_FINISHED')
    await send('scorer', g.m, { kind: 'period_end' }); await expect(finish('scorer', g.m)).rejects.toThrow('MATCH_NOT_FINISHED')
    await send('scorer', g.m, { kind: 'period_start' }); await send('scorer', g.m, { kind: 'goal', team_id: g.teams[1] }); await send('scorer', g.m, { kind: 'period_end' })
    await send('scorer', g.m, { kind: 'period_start', period: 5 })
    await send('scorer', g.m, { kind: 'penalty', team_id: g.teams[1], player_id: g.players[1][0] }); await send('scorer', g.m, { kind: 'penalty_missed', team_id: g.teams[0] }); await send('scorer', g.m, { kind: 'period_end' })
    expect(await finish('scorer', g.m)).toMatchObject({ status: 'completed', score_a: 1, score_b: 1 })
    expect((await as(null, 'select winner_team_id from matches where id = $1', [g.m]))[0].winner_team_id).toBe(g.teams[1])
    expect((await as(null, 'select goals from player_stats where player_id = $1', [g.players[1][0]]))[0].goals).toBe(0)
    expect((await as(null, 'select won, points from points_table where team_id = $1', [g.teams[1]]))[0]).toEqual({ won: 1, points: 2 })
    expect(await undo('scorer', g.m)).toMatchObject({ status: 'live', phase: 'penalties' })
    expect((await as(null, 'select points from points_table where team_id = $1', [g.teams[1]]))[0].points).toBe(0)
  })

  it('refuses an undo after the undo window, except for tournament staff', async () => {
    await as('sports', 'update tournaments set undo_window_minutes = 5 where id = $1', [g.t])
    await raw('alter table match_events disable trigger user'); await raw("update match_events set created_at = now() - interval '10 minutes' where match_id = $1", [g.m]); await raw('alter table match_events enable trigger user')
    await expect(undo('scorer', g.m)).rejects.toThrow('UNDO_WINDOW'); await undo('sports', g.m)
  })
})

describe('badminton and other sports', () => {
  const rally = async (m: string, team: string, n: number) => { let s: any; for (let i = 0; i < n; i++) s = await send('sports', m, { kind: 'point', team_id: team }); return s }
  it('plays deuce, the point cap, the interval and best of three', async () => {
    const g = await setUp('badminton', ', game_points, point_cap', ', 11, 15'); const [a, b] = g.teams; await as('sports', 'select start_match($1)', [g.m])
    await send('sports', g.m, { kind: 'server', team_id: b }); expect(await rally(g.m, a, 6)).toMatchObject({ phase: 'interval', live_state: { a: 6, server: a, game: 1 } })
    await rally(g.m, a, 4); await rally(g.m, b, 10)
    expect(await rally(g.m, a, 1)).toMatchObject({ phase: 'playing', score_a: 0 })
    for (let i = 0; i < 3; i++) { await rally(g.m, b, 1); await rally(g.m, a, 1) }
    expect(await rally(g.m, b, 1)).toMatchObject({ live_state: { a: 14, b: 14 } })
    expect(await rally(g.m, b, 1)).toMatchObject({ score_a: 0, score_b: 1, phase: 'game_break', live_state: { a: 0, b: 0, game: 2 }, sets: [{ a: 14, b: 15 }] })
    await expect(finish('sports', g.m)).rejects.toThrow('MATCH_NOT_FINISHED')
    expect(await rally(g.m, b, 11)).toMatchObject({ score_b: 2, phase: 'over', live_state: { winner: 'b' }, sets: [{ a: 14, b: 15 }, { a: 0, b: 11 }] })
    await expect(rally(g.m, a, 1)).rejects.toThrow('RESULT_READY')
    expect(await undo('sports', g.m)).toMatchObject({ score_b: 1, live_state: { b: 10, winner: null } })
    await rally(g.m, b, 1); expect(await finish('sports', g.m)).toMatchObject({ status: 'completed' })
  })

  it('scores a general sport by total points or by sets', async () => {
    const k = await setUp('kabaddi'); await as('sports', 'select start_match($1)', [k.m]); await send('sports', k.m, { kind: 'period_start' })
    await send('sports', k.m, { kind: 'point', team_id: k.teams[0], value: 3 }); await send('sports', k.m, { kind: 'period_end' }); await expect(send('sports', k.m, { kind: 'point', team_id: k.teams[0] })).rejects.toThrow('PERIOD_NOT_STARTED')
    await send('sports', k.m, { kind: 'period_start' }); await send('sports', k.m, { kind: 'point', team_id: k.teams[1], value: 2 })
    expect(await send('sports', k.m, { kind: 'period_end' })).toMatchObject({ score_a: 3, score_b: 2, sets: [{ a: 3, b: 0 }, { a: 0, b: 2 }] }); expect(await finish('sports', k.m)).toMatchObject({ status: 'completed' })
    const v = await setUp('volleyball', ', score_by_sets', ', true'); await as('sports', 'select start_match($1)', [v.m])
    for (const side of [0, 1, 0]) { await send('sports', v.m, { kind: 'period_start' }); await send('sports', v.m, { kind: 'point', team_id: v.teams[side], value: 5 }); await send('sports', v.m, { kind: 'period_end' }) }
    expect((await as(null, 'select score_a, score_b from matches where id = $1', [v.m]))[0]).toEqual({ score_a: 2, score_b: 1 })
  })
})

describe('BPL season: teams, engine and lottery', () => {
  const start = async () => (await as('super', 'select lottery_create($1, null) as id', [ids.season]))[0].id as string
  const view = async () => (await as('super', 'select lottery_view($1, null) as v', [ids.season]))[0].v
  beforeAll(async () => {
    ids.season = (await as('bpl', "insert into bpl_seasons (name, year, settings_json) values ('BPL', 2026, '{\"registration_open\": false, \"registration_deadline\": \"2026-12-01\", \"squad_max\": 8, \"team_budget\": 0}') returning id"))[0].id
    await as('bpl', 'select bpl_activate_season($1)', [ids.season])
    for (let n = 1; n <= 20; n++) ids[`p${n}`] = (await as('bpl', "select bpl_add_player($1, $2, 'all_rounder') as id", [ids.season, ids[`m${n}_id`]]))[0].id
    for (const k of ['A', 'B', 'C']) ids[k] = (await as('bpl', 'insert into bpl_teams (season_id, name, purse_budget) values ($1, $2, 0) returning id', [ids.season, `দল ${k}`]))[0].id
  }, 60_000)

  it('places a playing team admin in the squad and counts one who does not play', async () => {
    await as('bpl', 'update bpl_teams set team_admin_id = $1 where id = $2', [ids.m1_id, ids.A]); await as('bpl', 'update bpl_teams set team_admin_id = $1 where id = $2', [ids.m21_id, ids.B]); await as('bpl', 'update bpl_teams set team_admin_id = $1 where id = $2', [ids.m3_id, ids.C])
    expect((await as(null, 'select team_id from bpl_players where id = $1', [ids.p1]))[0].team_id).toBe(ids.A)
    expect(await raw('select bpl_squad_size($1) a, bpl_squad_size($2) b', [ids.A, ids.B])).toEqual([{ a: 1, b: 1 }])
    await expect(as('bpl', 'update bpl_teams set team_admin_id = $1 where id = $2', [ids.m1_id, ids.B])).rejects.toThrow('ADMIN_OTHER_TEAM'); await expect(as('bpl', 'update bpl_players set team_id = $1 where id = $2', [ids.B, ids.p1])).rejects.toThrow('ADMIN_OTHER_TEAM')
  })

  it('is for the Super Admin only, after the deadline, with an admin and a captain in every team', async () => {
    // Any admin may watch a draw, but only the Super Admin may open or run one.
    for (const who of ['bpl', 'sports']) {
      expect((await as(who, 'select lottery_view($1, null) as v', [ids.season]))[0].v).toBeTruthy()
      await expect(as(who, 'select lottery_create($1, null)', [ids.season])).rejects.toThrow('FORBIDDEN')
      await expect(as(who, 'select lottery_setup($1, 1)', [ids.season])).rejects.toThrow('FORBIDDEN')
    }
    for (const who of ['m1']) { await expect(as(who, 'select lottery_view($1, null)', [ids.season])).rejects.toThrow('FORBIDDEN'); await expect(as(who, 'select lottery_create($1, null)', [ids.season])).rejects.toThrow('FORBIDDEN') }
    await expect(as('super', 'select * from lottery_assignments')).rejects.toThrow('permission denied')
    await raw("update bpl_seasons set settings_json = settings_json || '{\"registration_deadline\": \"2099-01-01\"}' where id = $1", [ids.season])
    await expect(start()).rejects.toThrow('DEADLINE_OPEN')
    ids.early = (await as('super', "select lottery_create($1, null, 'কমিটির সিদ্ধান্তে আগে') as id", [ids.season]))[0].id
    expect((await raw("select reason from lottery_audit where action = 'created_early'"))[0].reason).toBe('কমিটির সিদ্ধান্তে আগে')
    await expect(as('super', 'select lottery_start($1)', [ids.early])).rejects.toThrow('LOTTERY_ROLES_MISSING')
    await as('super', "select lottery_reset($1, 'পরীক্ষা শেষ', 'RESET')", [ids.early]); await raw("update bpl_seasons set settings_json = settings_json || '{\"registration_deadline\": \"2026-12-01\"}' where id = $1", [ids.season])
    await as('bpl', 'update bpl_players set team_id = $1 where id = $2', [ids.B, ids.p2]); for (const [t, p] of [['A', 'p1'], ['B', 'p2'], ['C', 'p3']]) await as('bpl', 'update bpl_teams set captain_player_id = $1 where id = $2', [ids[p], ids[t]])
  })

  it('splits the pool evenly, gives the remainder to the smallest squads and hides undrawn names', async () => {
    ids.draw = await start(); await expect(start()).rejects.toThrow('LOTTERY_OPEN'); await as('super', 'select lottery_start($1)', [ids.draw])
    // 17 players, 3 teams: five each, and two extra. Sizes before are 1, 2 and 1, so A and C take them.
    const totals = await raw('select bpl_team_id as team, count(*)::int as n from lottery_assignments where session_id = $1 group by 1', [ids.draw])
    expect(Object.fromEntries(totals.map((r) => [r.team, r.n]))).toEqual({ [ids.A]: 6, [ids.B]: 5, [ids.C]: 6 })
    expect((await raw('select count(distinct bpl_player_id)::int as n from lottery_assignments where session_id = $1', [ids.draw]))[0].n).toBe(17)
    let v = await view(); expect(v.assignments).toEqual([]); expect(v.session.seed).toBeNull(); expect(v.session.seed_hash).toMatch(/^[0-9a-f]{64}$/); ids.hash = v.session.seed_hash
    const [{ r }] = await as('super', 'select lottery_reveal($1, 4) as r', [ids.draw]); expect(r.revealed.map((x: Row) => x.draw_no)).toEqual([1, 2, 3, 4]); expect(r.finished).toBe(false)
    v = await view(); expect(v.assignments).toHaveLength(4); expect(v.session).toMatchObject({ status: 'running', revealed: 4, total: 17 })
    await expect(as('super', 'select lottery_confirm($1)', [ids.draw])).rejects.toThrow('INVALID_STATUS')
    expect((await as('super', 'select lottery_reveal($1, 100) as r', [ids.draw]))[0].r.finished).toBe(true)
  })

  it('confirms once, tells the players, and publishes a seed anyone can check', async () => {
    expect((await as('super', 'select lottery_confirm($1) as n', [ids.draw]))[0].n).toBe(17); await expect(as('super', 'select lottery_confirm($1)', [ids.draw])).rejects.toThrow('INVALID_STATUS')
    expect((await raw('select count(*)::int as n from bpl_players where team_id is null'))[0].n).toBe(0)
    expect((await raw("select count(*)::int as n from team_roles where assigned_via = 'lottery' and lottery_session_id = $1 and ended_at is null", [ids.draw]))[0].n).toBe(17)
    expect((await as('m9', "select kind from notifications where kind = 'lottery'"))).toHaveLength(1)
    const { session, assignments } = await view(); expect(createHash('sha256').update(session.seed).digest('hex')).toBe(ids.hash)
    // Repeat the shuffle outside the database.
    const number = (counter: number, max: number) => { const limit = 2 ** 48 - (2 ** 48 % max); for (let i = 0; ; i++) { const n = parseInt(createHash('sha256').update(`${session.seed}:${counter}:${i}`).digest('hex').slice(0, 12), 16); if (n < limit) return n % max } }
    const pool = assignments.map((x: Row) => x.player_id).sort(); for (let i = pool.length; i >= 2; i--) { const j = number(pool.length - i, i); [pool[i - 1], pool[j]] = [pool[j], pool[i - 1]] }
    expect(assignments.map((x: Row) => x.player_id)).toEqual(pool)
  })

  it('needs a reason to move a drawn player, and a phrase to reset', async () => {
    const drawn = (await view()).assignments.find((x: Row) => x.team_id === ids.A)
    await expect(as('bpl', 'update bpl_players set team_id = $1 where id = $2', [ids.B, drawn.player_id])).rejects.toThrow('LOTTERY_REASON')
    await expect(as('super', "select lottery_move($1, $2, '')", [drawn.id, ids.B])).rejects.toThrow('REASON_REQUIRED')
    await as('super', "select lottery_move($1, $2, 'দুই দলের সম্মতিতে বদল')", [drawn.id, ids.B])
    expect((await raw('select team_id from bpl_players where id = $1', [drawn.player_id]))[0].team_id).toBe(ids.B); expect((await raw("select reason from lottery_audit where action = 'moved'"))[0].reason).toBe('দুই দলের সম্মতিতে বদল')
    await expect(as('super', "select lottery_reset($1, 'আবার লটারি হবে', 'reset')", [ids.draw])).rejects.toThrow('CONFIRM_PHRASE'); await as('super', "select lottery_reset($1, 'আবার লটারি হবে', 'RESET')", [ids.draw])
    expect((await raw('select count(*)::int as n from bpl_players where team_id is null'))[0].n).toBe(17)
  })

  it('never overfills a squad and reports who is left without a team', async () => {
    await as('bpl', 'update bpl_teams set max_squad_size = 4 where season_id = $1', [ids.season]); const id = await start(); await as('super', 'select lottery_start($1)', [id])
    expect((await raw('select unassigned, pool_size from lottery_sessions where id = $1', [id]))[0]).toEqual({ unassigned: 9, pool_size: 17 })
    await as('super', 'select lottery_reveal($1, 100)', [id]); await as('super', 'select lottery_confirm($1)', [id])
    expect(await raw('select bpl_squad_size(id) as n from bpl_teams')).toEqual([{ n: 4 }, { n: 4 }, { n: 4 }])
  })

  it('gives every team and every player the same chance', async () => {
    const seen = new Map<string, number>(); const list = Array.from({ length: 6 }, uuid)
    for (let i = 0; i < 1200; i++) { const [{ r }] = await raw('select lottery_shuffle($1::uuid[], $2, 0) as r', [list, `seed-${i}`]); seen.set(r[0], (seen.get(r[0]) ?? 0) + 1) }
    for (const id of list) { expect(seen.get(id)).toBeGreaterThan(140); expect(seen.get(id)).toBeLessThan(260) }
  })

  it('lets a team admin propose a change that only staff can apply', async () => {
    const propose = (who: string, team: string) => as(who, "select propose_team_change('bpl', $1, '{\"short_name\": \"ABC\"}', '') as id", [team])
    await expect(propose('m1', ids.B)).rejects.toThrow('FORBIDDEN'); await expect(propose('m9', ids.A)).rejects.toThrow('FORBIDDEN')
    const [{ id }] = await propose('m1', ids.A); await expect(propose('m1', ids.A)).rejects.toThrow('REQUEST_PENDING'); await expect(as('m1', 'select review_team_change($1, true)', [id])).rejects.toThrow('FORBIDDEN')
    await as('bpl', 'select review_team_change($1, true)', [id]); expect((await as(null, 'select short_name from bpl_teams where id = $1', [ids.A]))[0].short_name).toBe('ABC')
  })

  it('retires batters without a ball, keeps the first version of a corrected ball and waits for the end of the innings', async () => {
    await as('super', 'update bpl_settings set players_per_side = 4, auto_end_innings = false where season_id = $1', [ids.season])
    const [t] = await as('bpl', "insert into bpl_tournaments (season_id, name, format, overs_per_match) values ($1, 'লিগ', 'round_robin', 1) returning id", [ids.season]); const match = uuid()
    await as('bpl', 'select bpl_save_fixtures($1, $2::jsonb, false)', [t.id, JSON.stringify([{ id: match, match_no: 1, stage: 'group', round: 1, bracket_pos: 0, team_a_id: ids.A, team_b_id: ids.C, venue: 'মাঠ', match_datetime: '2026-12-28T09:00+06' }])])
    const [a, c] = await Promise.all([ids.A, ids.C].map(async (team) => (await raw('select id from bpl_players where team_id = $1 order by id', [team])).map((r) => r.id)))
    const ball = async (p: Row) => (await as('bpl', 'select bpl_record_ball($1, $2::jsonb) as s', [match, JSON.stringify({ client_uuid: uuid(), ...p })]))[0].s
    await as('bpl', "select bpl_start_match($1, $2, 'bat')", [match, ids.A]); await as('bpl', 'select bpl_start_innings($1, $2, $3, $4, $5)', [match, ids.A, a[0], a[1], c[0]])
    await expect(ball({ wicket_type: 'retired_hurt' })).rejects.toThrow('INVALID_BALL')
    let s = await ball({ extra_type: 'dead', wicket_type: 'retired_hurt', next_batter_id: a[2] }); expect(s.innings).toMatchObject({ total_runs: 0, wickets: 0, legal_balls: 0, striker_id: a[2] })
    s = await ball({ extra_type: 'dead', wicket_type: 'retired_out', next_batter_id: a[0] }); expect(s.innings).toMatchObject({ wickets: 1, legal_balls: 0, striker_id: a[0] })
    s = await ball({ runs: 4 }); const id = s.ball.id; await as('bpl', "select bpl_correct_ball($1, 6, null, 0, 'ছয় ছিল')", [id])
    expect(await raw('select runs, is_undone, revises_id from bpl_balls where id = $1 or revises_id = $1 order by revises_id nulls first', [id])).toEqual([{ runs: 4, is_undone: true, revises_id: null }, { runs: 6, is_undone: false, revises_id: id }])
    for (let i = 0; i < 5; i++) s = await ball({}); expect(s.innings).toMatchObject({ total_runs: 6, legal_balls: 6, is_closed: false }); await expect(ball({})).rejects.toThrow('INNINGS_COMPLETE')
    await expect(as('bpl', "select bpl_declare_result($1, $2::jsonb)", [match, JSON.stringify({ type: 'runs', winner_team_id: ids.A, margin: 6 })])).rejects.toThrow('MATCH_NOT_FINISHED')
    await as('bpl', "select bpl_end_innings($1, 'ওভার শেষ')", [match]); expect((await as(null, 'select status from bpl_matches where id = $1', [match]))[0].status).toBe('live')
  })
})

describe('public reading', () => {
  it('lists competitions of both kinds and never the private sponsor data', async () => {
    expect(new Set((await as(null, 'select type from competitions')).map((r) => r.type))).toEqual(new Set(['bpl', 'football', 'badminton', 'other']))
    await raw("insert into sponsors (name, on_bpl) values ('দোকান', true)"); const [row] = await as(null, 'select * from public_sponsors'); expect(Object.keys(row).sort()).toEqual(['id', 'logo_url', 'name', 'on_bpl', 'on_tournaments', 'sort_order', 'website'])
    await expect(as(null, 'select * from sponsors')).rejects.toThrow('permission denied')
  })
  it('opens none of the new functions to visitors', async () => {
    const names = ['match_record_event', 'match_undo_event', 'match_finish', 'lock_match', 'assign_match_scorer', 'lottery_view', 'lottery_start', 'lottery_reveal', 'lottery_confirm', 'lottery_reset', 'lottery_move', 'lottery_create', 'propose_team_change', 'review_team_change', 'match_project']
    expect(await raw("select proname from pg_proc p where pronamespace = 'public'::regnamespace and proname = any($1) and has_function_privilege('anon', p.oid, 'execute')", [names])).toEqual([])
  })

  it('lists every inner BPL tournament separately and keeps the season projection', async () => {
    const old = (await raw("insert into bpl_seasons (name, year, settings_json) values ('BPL 2025', 2025, '{\"registration_open\": false}') returning id"))[0].id as string
    const a = (await raw('insert into bpl_teams (season_id, name, purse_budget) values ($1, $2, 0) returning id', [old, 'পুরনো দল A']))[0].id as string
    const b = (await raw('insert into bpl_teams (season_id, name, purse_budget) values ($1, $2, 0) returning id', [old, 'পুরনো দল B']))[0].id as string
    const tour = (await raw('insert into bpl_tournaments (season_id, name, format) values ($1, $2, $3) returning id', [old, 'লিগ', 'round_robin']))[0].id as string
    const tour2 = (await raw('insert into bpl_tournaments (season_id, name, format) values ($1, $2, $3) returning id', [old, 'নকআউট', 'knockout']))[0].id as string
    await raw('insert into bpl_matches (tournament_id, match_no, team_a_id, team_b_id, status, match_datetime) values ($1, 1, $2, $3, $4, $5)', [tour, a, b, 'completed', '2025-12-01 12:00+06'])
    await raw('insert into bpl_matches (tournament_id, match_no, team_a_id, team_b_id, status, match_datetime) values ($1, 1, $2, $3, $4, $5)', [tour2, a, b, 'completed', '2025-12-02 12:00+06'])
    await raw('insert into bpl_awards (season_id, award, team_id) values ($1, $2, $3)', [old, 'champion', a])

    const list = await as(null, 'select type, id, season_id, tournament_id, status, team_count, match_count, tournament_count, tournament_names_bn, champion_bn, start_date from competitions order by type, year desc')
    const inner = list.filter((x) => x.season_id === old)
    expect(inner).toHaveLength(2)
    expect(inner.map((x) => x.id).sort()).toEqual([tour, tour2].sort())
    expect(inner.find((x) => x.id === tour)).toMatchObject({ type: 'bpl', season_id: old, tournament_id: tour, status: 'completed', team_count: 2, match_count: 1, tournament_count: 1, tournament_names_bn: 'লিগ', champion_bn: 'পুরনো দল A' })
    expect(new Date(inner.find((x) => x.id === tour)?.start_date as Date).toISOString().slice(0, 10)).toBe('2025-12-01')
    expect(inner.find((x) => x.id === tour2)).toMatchObject({ status: 'completed', match_count: 1, tournament_names_bn: 'নকআউট' })

    const seasonRows = await as(null, 'select type from bpl_season_list')
    expect(seasonRows.length).toBeGreaterThan(0)
    expect(seasonRows.every((row) => row.type === 'bpl')).toBe(true)
    const [season] = await as(null, 'select id, status, team_count, match_count, tournament_count, tournament_names_bn, champion_bn from bpl_season_list where id = $1', [old])
    expect(season).toMatchObject({ id: old, status: 'completed', team_count: 2, match_count: 2, tournament_count: 2, champion_bn: 'পুরনো দল A' })
    expect(season.tournament_names_bn).toContain('লিগ'); expect(season.tournament_names_bn).toContain('নকআউট')
    expect(list.find((x) => x.season_id === ids.season)).toMatchObject({ type: 'bpl', season_id: ids.season })
    expect(list.some((x) => x.type === 'football')).toBe(true)
    const [regular] = await raw("select id from tournaments where sport_key = 'football' limit 1")
    expect(list.find((x) => x.id === regular.id)).toMatchObject({ type: 'football', season_id: null, tournament_id: regular.id })

    const [counter] = await as(null, "select (public_stats() ->> 'tournaments')::int as actual, ((select count(*) from tournaments where status not in ('draft', 'cancelled')) + (select count(*) from bpl_tournaments))::int as expected")
    expect(counter.actual).toBe(counter.expected)
    const [leader] = await as(null, 'select tournament_id, player_id, runs from bpl_tournament_leaders limit 1')
    expect(leader).toBeTruthy()

    // An empty season is still a draft, but its newly added inner tournament is public immediately.
    const fresh = (await raw("insert into bpl_seasons (name, year, settings_json) values ('BPL 2029', 2029, '{\"registration_open\": false}') returning id"))[0].id as string
    expect((await as(null, 'select status from bpl_season_list where id = $1', [fresh]))[0].status).toBe('draft')
    const empty = (await raw('insert into bpl_tournaments (season_id, name, format) values ($1, $2, $3) returning id', [fresh, 'নতুন লিগ', 'round_robin']))[0].id as string
    expect((await as(null, 'select type, season_id, status, match_count, tournament_count from competitions where id = $1', [empty]))[0]).toMatchObject({ type: 'bpl', season_id: fresh, status: 'ongoing', match_count: 0, tournament_count: 1 })
  })
})
