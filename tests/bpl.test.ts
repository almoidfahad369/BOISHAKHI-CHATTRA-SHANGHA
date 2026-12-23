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
async function member(n: number, approve = true) {
  const key = `m${n}`; const mobile = `017220000${String(n).padStart(2, '0')}`
  ids[key] = (await createAuthUser(db, { email: `${key}@test.local`, password: 'password1', user_metadata: { full_name: key, mobile } })).id
  const [area] = await raw("select id from areas where name_en = 'Rajpara'")
  const [r] = await asRole(db, 'service_role', null, async (tx: any) => (await tx.query('select submit_membership_application($1::jsonb) as r', [JSON.stringify({
    user_id: ids[key], area_id: area.id, full_name_bn: `খেলোয়াড় ${n}`, full_name_en: `Player ${n}`, mobile, dob: '2001-04-14', photo_url: 'x/photo.jpg', full_address: 'রাজপাড়া, পূর্বধলা', membership_type: 'both',
  })])).rows)
  ids[`${key}_member`] = r.r.id
  if (approve) { await as('super', 'select verify_member_area($1)', [r.r.id]); await as('super', 'select approve_member($1)', [r.r.id]) }
}
const applyTo = (n: number, extra: Row = {}) => as(`m${n}`, 'select bpl_apply($1::jsonb) as id', [JSON.stringify({ playing_role: 'batsman', batting_style: 'right', bowling_style: 'none', ...extra })])
const ball = async (who: string, match: string, extra: Row = {}) => (await as(who, 'select bpl_record_ball($1, $2::jsonb) as s', [match, JSON.stringify({ client_uuid: uuid(), ...extra })]))[0].s
const crease = (i: Row, bowler: string) => as('scorer', 'select bpl_set_crease($1, $2, $3, $4)', [ids.match, i.striker_id, i.non_striker_id, bowler])
const pl = (n: number) => ids[`p${n}`]

beforeAll(async () => {
  db = await createDatabase()
  await user('super', 'super_admin'); await user('bpl', 'bpl_admin'); await user('scorer'); await user('viewer'); await user('finance', 'finance_admin')
  for (let n = 1; n <= 9; n++) await member(n)
  await member(10, false)
}, 60_000)

describe('BPL seasons and applications', () => {
  it('creates a season with its settings and only one active season', async () => {
    const [a] = await as('bpl', "insert into bpl_seasons (name, year) values ('BPL ২০২৫', 2025) returning id")
    const [b] = await as('bpl', "insert into bpl_seasons (name, year) values ('BPL ২০২৬', 2026) returning id")
    ids.old = a.id; ids.season = b.id
    await expect(applyTo(1)).rejects.toThrow('REGISTRATION_CLOSED')
    await as('bpl', 'select bpl_activate_season($1)', [a.id]); await as('bpl', 'select bpl_activate_season($1)', [b.id])
    expect(await as(null, 'select id from bpl_seasons where is_active')).toEqual([{ id: b.id }])
    expect(await as(null, 'select points_win, points_tie, points_loss from bpl_settings where season_id = $1', [b.id])).toEqual([{ points_win: 2, points_tie: 1, points_loss: 0 }])
  })

  it('accepts one application per approved member and season', async () => {
    for (let n = 1; n <= 8; n++) await applyTo(n, n === 2 ? { playing_role: 'wicket_keeper' } : {})
    await expect(applyTo(1)).rejects.toThrow('ALREADY_APPLIED')
    await expect(applyTo(10)).rejects.toThrow('MEMBER_NOT_APPROVED')
    await expect(raw("insert into bpl_applications (member_id, season_id, playing_role) values ($1, $2, 'bowler')", [ids.m1_member, ids.season])).rejects.toThrow('bpl_applications_member_season_key')
    await expect(raw("insert into bpl_applications (member_id, season_id, playing_role) values ($1, $2, 'bowler')", [ids.m10_member, ids.season])).rejects.toThrow('MEMBER_NOT_APPROVED')
    await expect(applyTo(9, { photo_url: `member-docs/${ids.m1}/nid.jpg` })).rejects.toThrow('FILE_INVALID')
    await applyTo(9)
    expect(await as('m1', 'select status from bpl_applications')).toEqual([{ status: 'pending' }])
  })

  it('approval creates the player, rejection needs a reason, both notify the member', async () => {
    const list = await as('bpl', 'select a.id, m.n from bpl_applications a join (select unnest($1::uuid[]) as id, generate_series(1, 9) as n) m on m.id = a.member_id order by m.n', [Array.from({ length: 9 }, (_, i) => ids[`m${i + 1}_member`])])
    const nine = list[8].id
    await expect(as('finance', 'select bpl_review_applications($1, true)', [[nine]])).rejects.toThrow('FORBIDDEN')
    await expect(as('m1', 'select bpl_review_applications($1, true)', [[nine]])).rejects.toThrow('FORBIDDEN')
    await expect(as('bpl', "select bpl_review_applications($1, false, 'না')", [[nine]])).rejects.toThrow('REASON_REQUIRED')
    await as('bpl', "select bpl_review_applications($1, false, 'কোটা পূর্ণ হয়ে গেছে')", [[nine]])
    expect((await as('m9', 'select status, rejection_reason from bpl_applications'))[0]).toEqual({ status: 'rejected', rejection_reason: 'কোটা পূর্ণ হয়ে গেছে' })
    expect((await as('bpl', 'select bpl_review_applications($1, true) as n', [list.slice(0, 8).map((r) => r.id)]))[0].n).toBe(8)
    await expect(as('bpl', 'select bpl_review_applications($1, true)', [[list[0].id]])).rejects.toThrow('INVALID_STATUS')
    expect((await as('m1', "select link from notifications where kind = 'bpl'"))[0].link).toBe('/portal/bpl')
    const players = await as(null, 'select id, name_en, is_wicketkeeper from bpl_players order by name_en')
    expect(players).toHaveLength(8); expect(players[1].is_wicketkeeper).toBe(true)
    players.forEach((p, i) => { ids[`p${i + 1}`] = p.id })
  })

  it('gives BPL Admins a limited application list, and nobody else', async () => {
    const [{ r }] = await as('bpl', "select bpl_application_list($1, 'approved', null, null, 'Player 3') as r", [ids.season])
    expect(r.total).toBe(1); expect(r.rows[0].area_en).toBe('Rajpara'); expect(r.rows[0]).not.toHaveProperty('nid_number')
    expect(await as('bpl', 'select id from members')).toHaveLength(0)
    await expect(as('finance', 'select bpl_application_list($1)', [ids.season])).rejects.toThrow('FORBIDDEN')
  })
})

describe('BPL teams and access', () => {
  it('keeps budget, squad and captain consistent', async () => {
    for (const k of ['A', 'B']) ids[k] = (await as('bpl', 'insert into bpl_teams (season_id, name, purse_budget) values ($1, $2, 1000) returning id', [ids.season, `দল ${k}`]))[0].id
    for (let n = 1; n <= 8; n++) await as('bpl', 'update bpl_players set team_id = $1, price = 200 where id = $2', [n <= 4 ? ids.A : ids.B, pl(n)])
    expect(Number((await as(null, 'select remaining_budget from bpl_teams where id = $1', [ids.A]))[0].remaining_budget)).toBe(200)
    await expect(as('bpl', 'update bpl_players set price = 500 where id = $1', [pl(1)])).rejects.toThrow('PURSE_EXCEEDED')
    await expect(as('bpl', 'update bpl_teams set captain_player_id = $1 where id = $2', [pl(5), ids.A])).rejects.toThrow('PLAYER_NOT_IN_TEAM')
    await as('bpl', 'update bpl_teams set captain_player_id = $1 where id = $2', [pl(1), ids.A])
    expect((await as(null, 'select is_captain from bpl_players where id = $1', [pl(1)]))[0].is_captain).toBe(true)
  })

  it('refuses writes outside the granted columns and roles', async () => {
    await expect(as('bpl', "update bpl_applications set status = 'approved'")).rejects.toThrow('permission denied')
    await expect(as('bpl', 'update bpl_matches set is_locked = false')).rejects.toThrow('permission denied')
    await expect(as('bpl', "select bpl_log('x', null, null, null, null, null, null)")).rejects.toThrow('permission denied')
    await expect(as(null, 'select * from bpl_applications')).rejects.toThrow('permission denied')
    expect(await as('bpl', 'update bpl_settings set points_win = 3 returning id')).toHaveLength(0)
    expect(await as('finance', "update bpl_teams set name = 'xx' returning id")).toHaveLength(0)
    await expect(as('bpl', 'select bpl_enrol_scorer($1)', [ids.scorer])).rejects.toThrow('FORBIDDEN')
    await expect(as('bpl', 'insert into user_roles (user_id, role_id) select $1, id from roles where key = $2', [ids.bpl, 'super_admin'])).rejects.toThrow('row-level security')
  })

  it('exposes no BPL function to anonymous visitors except the status helper', async () => {
    const open = await raw("select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'bpl\\_%' and has_function_privilege('anon', p.oid, 'execute')")
    expect(open.map((r) => r.proname)).toEqual(['bpl_done'])
  })
})

describe('BPL fixtures', () => {
  it('blocks venue, team and umpire clashes', async () => {
    ids.t = (await as('bpl', "insert into bpl_tournaments (season_id, name, format, overs_per_match) values ($1, 'লিগ', 'round_robin', 1) returning id", [ids.season]))[0].id
    await as('super', 'update bpl_settings set players_per_side = 4 where season_id = $1', [ids.season])
    const save = (rows: Row[], replace = false) => as('bpl', 'select bpl_save_fixtures($1, $2::jsonb, $3) as n', [ids.t, JSON.stringify(rows), replace])
    const row = (no: number, time: string, venue = 'কলেজ মাঠ') => ({ id: uuid(), match_no: no, stage: 'group', round: no, bracket_pos: 0, group_name: 'A', team_a_id: ids.A, team_b_id: ids.B, venue, match_datetime: time })
    await expect(save([row(1, '2026-12-28T09:00+06'), row(2, '2026-12-28T10:00+06')])).rejects.toThrow('VENUE_CONFLICT')
    await expect(save([row(1, '2026-12-28T09:00+06'), row(2, '2026-12-28T10:00+06', 'অন্য মাঠ')])).rejects.toThrow('TEAM_CONFLICT')
    const rows = [row(1, '2026-12-28T09:00+06'), row(2, '2026-12-29T09:00+06')]
    await save(rows); ids.match = rows[0].id; ids.match2 = rows[1].id
    await expect(save(rows)).rejects.toThrow('FIXTURES_EXIST')
    await expect(as('bpl', "update bpl_matches set match_datetime = '2026-12-29T10:00+06' where id = $1", [ids.match])).rejects.toThrow('VENUE_CONFLICT')
    expect(await as(null, 'select played, points from bpl_points_list')).toEqual([{ played: 0, points: 0 }, { played: 0, points: 0 }])
  })
})

describe('BPL scoring', () => {
  it('lets only the assigned primary scorer write', async () => {
    for (const u of ['scorer', 'viewer']) await as('super', 'select bpl_enrol_scorer($1)', [ids[u]])
    await expect(as('scorer', "select bpl_start_match($1, $2, 'bat')", [ids.match, ids.A])).rejects.toThrow('FORBIDDEN')
    await as('bpl', "select bpl_assign_scorer($1, $2, 'primary')", [ids.match, ids.scorer]); await as('bpl', "select bpl_assign_scorer($1, $2, 'read_only')", [ids.match, ids.viewer])
    await expect(as('viewer', "select bpl_start_match($1, $2, 'bat')", [ids.match, ids.A])).rejects.toThrow('FORBIDDEN')
    await expect(as('scorer', "select bpl_start_match($1, $2, 'bat')", [ids.match2, ids.A])).rejects.toThrow('FORBIDDEN')
    expect(await as('scorer', 'select id, permission_level from bpl_scorer_matches')).toEqual([{ id: ids.match, permission_level: 'primary' }])
    await as('scorer', "select bpl_start_match($1, $2, 'bat')", [ids.match, ids.A])
    // The scorer role opens nothing else.
    expect((await as('scorer', 'select is_staff() as s'))[0].s).toBe(false)
    expect(await as('scorer', 'select id from users')).toHaveLength(1)
    expect(await as('scorer', 'select id from bpl_score_audit')).toHaveLength(0)
    await expect(as('scorer', 'select bpl_overview($1)', [ids.season])).rejects.toThrow('FORBIDDEN')
  })

  it('counts runs, extras, wickets and strike, ignores repeated sends', async () => {
    await as('scorer', 'select bpl_start_innings($1, $2, $3, $4, $5)', [ids.match, ids.A, pl(1), pl(2), pl(5)])
    const same = uuid()
    await ball('scorer', ids.match, { runs: 1, client_uuid: same })
    let s = await ball('scorer', ids.match, { runs: 1, client_uuid: same })
    expect(s.innings).toMatchObject({ total_runs: 1, legal_balls: 1, striker_id: pl(2) })
    s = await ball('scorer', ids.match, { extra_type: 'wide', extra_runs: 0 }); expect(s.innings).toMatchObject({ total_runs: 2, legal_balls: 1 })
    s = await ball('scorer', ids.match, { extra_type: 'noball', runs: 4 }); expect(s.innings).toMatchObject({ total_runs: 7, legal_balls: 1 })
    s = await ball('scorer', ids.match, { extra_type: 'legbye', extra_runs: 2 }); expect(s.innings).toMatchObject({ total_runs: 9, legal_balls: 2 })
    await expect(ball('scorer', ids.match, { wicket_type: 'caught', runs: 1 })).rejects.toThrow('INVALID_BALL')
    s = await ball('scorer', ids.match, { wicket_type: 'caught', fielder_id: pl(6), next_batter_id: pl(3) }); expect(s.innings).toMatchObject({ wickets: 1, striker_id: pl(3), non_striker_id: pl(1) })
    await expect(ball('scorer', ids.match, { wicket_type: 'bowled', next_batter_id: pl(2) })).rejects.toThrow('BATTER_OUT')
  })

  it('undoes only with a reason and logs it twice', async () => {
    await expect(as('scorer', "select bpl_undo_ball($1, '')", [ids.match])).rejects.toThrow('REASON_REQUIRED')
    const [{ s }] = await as('scorer', "select bpl_undo_ball($1, 'ভুল বোতাম চাপা হয়েছে') as s", [ids.match])
    expect(s.innings).toMatchObject({ wickets: 0, legal_balls: 2, striker_id: pl(2) })
    const [log] = await as('bpl', "select reason, changed_by from bpl_score_audit where action = 'ball_undo'")
    expect(log).toEqual({ reason: 'ভুল বোতাম চাপা হয়েছে', changed_by: ids.scorer })
    expect(await raw("select id from audit_logs where table_name = 'bpl_balls' and action = 'update'")).toHaveLength(1)
  })

  it('stops a locked match, then finishes it with result, points, NRR and statistics', async () => {
    await expect(as('scorer', "select bpl_lock_match($1, true, 'জরুরি কারণ')", [ids.match])).rejects.toThrow('FORBIDDEN')
    await as('bpl', "select bpl_lock_match($1, true, 'জরুরি কারণ')", [ids.match])
    await expect(ball('scorer', ids.match, { runs: 1 })).rejects.toThrow('MATCH_LOCKED')
    await expect(as('super', 'select bpl_undo_ball($1, $2)', [ids.match, 'লক থাকা অবস্থায়'])).rejects.toThrow('MATCH_LOCKED')
    await as('bpl', "select bpl_lock_match($1, false, 'সমস্যা মিটেছে')", [ids.match])
    let s: any
    for (let i = 0; i < 4; i++) s = await ball('scorer', ids.match, { runs: 0 })
    expect(s.innings).toMatchObject({ total_runs: 9, legal_balls: 6, is_closed: true, bowler_id: null })
    await as('scorer', 'select bpl_start_innings($1, $2, $3, $4, $5)', [ids.match, ids.B, pl(5), pl(6), pl(1)])
    await ball('scorer', ids.match, { runs: 6 }); s = await ball('scorer', ids.match, { runs: 4 })
    expect(s.status).toBe('completed'); expect(s.result_json).toEqual({ type: 'wickets', winner_team_id: ids.B, margin: 3 })
    const table = await as(null, 'select team_id, played, won, lost, points, nrr, place from bpl_points_list order by place')
    expect(table[0]).toMatchObject({ team_id: ids.B, played: 1, won: 1, points: 2, place: 1 }); expect(Number(table[0].nrr)).toBe(21)
    expect(table[1]).toMatchObject({ team_id: ids.A, lost: 1, points: 0 }); expect(Number(table[1].nrr)).toBe(-21)
    const [five] = await as(null, 'select runs, balls_faced, fours, sixes, strike_rate, runs_conceded, overs_bowled from bpl_leaders where player_id = $1', [pl(5)])
    expect(five).toMatchObject({ runs: 10, balls_faced: 2, fours: 1, sixes: 1, runs_conceded: 7 }); expect(Number(five.strike_rate)).toBe(500); expect(Number(five.overs_bowled)).toBe(1)
  })

  it('names a Man of the Match, corrects a ball and re-opens on undo', async () => {
    const mom = { type: 'wickets', winner_team_id: ids.B, margin: 3, mom_player_id: pl(5) }
    await as('bpl', 'select bpl_declare_result($1, $2::jsonb)', [ids.match, JSON.stringify(mom)])
    expect((await as(null, 'select mom_awards from bpl_leaders where player_id = $1', [pl(5)]))[0].mom_awards).toBe(1)
    await expect(as('bpl', 'select bpl_declare_result($1, $2::jsonb)', [ids.match, JSON.stringify({ ...mom, winner_team_id: ids.A })])).rejects.toThrow('REASON_REQUIRED')
    const [first] = await raw('select b.id from bpl_balls b join bpl_innings i on i.id = b.innings_id where b.match_id = $1 and i.number = 1 and b.seq = 1', [ids.match])
    await expect(as('scorer', "select bpl_correct_ball($1, 0, null, 0, 'ভুল রান ছিল')", [first.id])).rejects.toThrow('FORBIDDEN')
    await expect(as('bpl', "select bpl_correct_ball($1, 0, 'wide', 0, 'ভুল রান ছিল')", [first.id])).rejects.toThrow('CORRECTION_CHANGES_OVER')
    await expect(as('bpl', "select bpl_correct_ball($1, 3, null, 0, 'ভুল রান ছিল')", [first.id])).rejects.toThrow('CORRECTION_REOPENS')
    await as('bpl', "select bpl_correct_ball($1, 0, null, 0, 'ভুল রান ছিল')", [first.id])
    expect(await as(null, 'select total_runs, target from bpl_innings where match_id = $1 order by number', [ids.match])).toEqual([{ total_runs: 8, target: null }, { total_runs: 10, target: 9 }])
    expect((await as(null, 'select result_json from bpl_matches where id = $1', [ids.match]))[0].result_json.mom_player_id).toBe(pl(5))
    await as('scorer', "select bpl_undo_ball($1, 'শেষ বল ভুল ছিল')", [ids.match])
    expect((await as(null, 'select played from bpl_points_list order by place limit 1'))[0].played).toBe(0)
    let s = await ball('scorer', ids.match, { runs: 1 })
    expect(s.status).toBe('live')
    for (let i = 0; i < 4; i++) s = await ball('scorer', ids.match, { runs: i === 0 ? 1 : 0 })
    expect(s.result_json).toEqual({ type: 'tie' })
    expect((await as(null, 'select tie, points from bpl_points_list'))).toEqual([{ tie: 1, points: 1 }, { tie: 1, points: 1 }])
  })

  it('overrides points with a reason and brings them back', async () => {
    const [row] = await as('bpl', 'select id from bpl_points_table where team_id = $1', [ids.A])
    const values = JSON.stringify({ played: 1, won: 1, lost: 0, tie: 0, points: 5, nrr: 1.5 })
    await expect(as('bpl', "select bpl_override_points($1, $2::jsonb, '')", [row.id, values])).rejects.toThrow('REASON_REQUIRED')
    await as('bpl', "select bpl_override_points($1, $2::jsonb, 'কমিটির সিদ্ধান্ত')", [row.id, values])
    await as('bpl', 'select bpl_recalculate($1)', [ids.season])
    expect((await as(null, 'select points, is_manual_override from bpl_points_table where id = $1', [row.id]))[0]).toEqual({ points: 5, is_manual_override: true })
    expect((await raw("select count(*)::int as n from audit_logs where table_name = 'bpl_points_table'"))[0].n).toBeGreaterThan(0)
    await as('bpl', "select bpl_clear_override($1, 'আগের হিসাব ঠিক')", [row.id])
    expect((await as(null, 'select points from bpl_points_table where id = $1', [row.id]))[0].points).toBe(1)
  })

  it('stops consecutive overs, ends an over, revises a target only when DLS is on', async () => {
    await as('bpl', 'update bpl_tournaments set overs_per_match = 2 where id = $1', [ids.t])
    await as('super', 'update bpl_settings set auto_strike_rotation = false where season_id = $1', [ids.season])
    await as('bpl', "select bpl_assign_scorer($1, $2, 'primary')", [ids.match2, ids.scorer])
    ids.match = ids.match2
    await as('scorer', "select bpl_start_match($1, $2, 'bowl')", [ids.match, ids.A])
    await as('scorer', 'select bpl_start_innings($1, $2, $3, $4, $5)', [ids.match, ids.B, pl(5), pl(6), pl(1)])
    let s = await ball('scorer', ids.match, { runs: 1 }); expect(s.innings.striker_id).toBe(pl(5))
    await expect(as('scorer', 'select bpl_end_over($1, $2)', [ids.match, pl(2)])).rejects.toThrow('OVER_NOT_COMPLETE')
    for (let i = 0; i < 5; i++) s = await ball('scorer', ids.match, {})
    await expect(ball('scorer', ids.match, {})).rejects.toThrow('SELECT_BOWLER')
    await expect(crease(s.innings, pl(1))).rejects.toThrow('CONSECUTIVE_OVER')
    await as('scorer', 'select bpl_end_over($1, $2)', [ids.match, pl(2)])
    await as('scorer', "select bpl_end_innings($1, 'বৃষ্টির কারণে')", [ids.match])
    await as('scorer', 'select bpl_start_innings($1, $2, $3, $4, $5)', [ids.match, ids.A, pl(1), pl(2), pl(5)])
    await expect(as('bpl', "select bpl_revise_target($1, 1, 4, 'বৃষ্টির কারণে')", [ids.match])).rejects.toThrow('DLS_DISABLED')
    await as('super', 'update bpl_settings set dls_enabled = true where season_id = $1', [ids.season])
    await as('bpl', "select bpl_revise_target($1, 1, 4, 'বৃষ্টির কারণে')", [ids.match])
    s = await ball('scorer', ids.match, { runs: 4 })
    expect(s.result_json).toEqual({ type: 'wickets', winner_team_id: ids.A, margin: 3, revised: true })
  })

  it('revokes a scorer at once', async () => {
    await as('super', "select bpl_revoke_scorer($1, 'দায়িত্ব শেষ হয়েছে')", [ids.scorer])
    await expect(as('scorer', "select bpl_undo_ball($1, 'আবার চেষ্টা')", [ids.match])).rejects.toThrow('FORBIDDEN')
    expect((await as(null, 'select primary_scorer_id from bpl_matches where id = $1', [ids.match]))[0].primary_scorer_id).toBeNull()
  })
})

describe('BPL knockout and history', () => {
  it('fills knockout slots from the groups and moves winners forward', async () => {
    for (const k of ['C', 'D']) ids[k] = (await as('bpl', 'insert into bpl_teams (season_id, name) values ($1, $2) returning id', [ids.season, `দল ${k}`]))[0].id
    ids.cup = (await as('bpl', "insert into bpl_tournaments (season_id, name, format) values ($1, 'কাপ', 'group_knockout') returning id", [ids.season]))[0].id
    const [g1, g2, s1, s2, f] = [1, 2, 3, 4, 5].map(uuid)
    const base = { round: 1, bracket_pos: 0, venue: '' }
    await as('bpl', 'select bpl_save_fixtures($1, $2::jsonb)', [ids.cup, JSON.stringify([
      { ...base, id: g1, match_no: 1, stage: 'group', group_name: 'A', team_a_id: ids.A, team_b_id: ids.B }, { ...base, id: g2, match_no: 2, stage: 'group', group_name: 'B', team_a_id: ids.C, team_b_id: ids.D },
      { ...base, id: s1, match_no: 3, stage: 'semi', slot_a: 'A1', slot_b: 'B2', next_match_id: f, next_slot: 'a' }, { ...base, id: s2, match_no: 4, stage: 'semi', slot_a: 'B1', slot_b: 'A2', next_match_id: f, next_slot: 'b' },
      { ...base, id: f, match_no: 5, stage: 'final' }])])
    const win = (m: string, t: string | null, type = 'walkover', reason = '') => as('bpl', 'select bpl_declare_result($1, $2::jsonb)', [m, JSON.stringify({ type, winner_team_id: t, reason })])
    const teams = async (m: string) => (await as(null, 'select team_a_id as a, team_b_id as b from bpl_matches where id = $1', [m]))[0]
    await win(g1, ids.B); expect(await teams(s1)).toEqual({ a: null, b: null })
    await win(g2, ids.C); expect(await teams(s1)).toEqual({ a: ids.B, b: ids.D }); expect(await teams(s2)).toEqual({ a: ids.C, b: ids.A })
    await win(g1, ids.A, 'walkover', 'প্রতিবাদের পর বদল'); expect(await teams(s1)).toEqual({ a: ids.A, b: ids.D })
    await expect(win(s1, null, 'tie')).rejects.toThrow('WINNER_REQUIRED')
    await win(s1, ids.A); await win(s2, ids.C); expect(await teams(f)).toEqual({ a: ids.A, b: ids.C })
    await win(f, ids.C)
    await expect(win(s1, ids.D, 'walkover', 'পুনর্বিবেচনা করা হলো')).rejects.toThrow('NEXT_MATCH_STARTED')
    expect((await as('bpl', 'select bpl_remove_team($1) as r', [ids.C]))[0].r).toBe('archived')
    await as('bpl', 'select bpl_save_awards($1, $2::jsonb)', [ids.season, JSON.stringify({ champion: ids.C, runner_up: ids.A, best_batsman: pl(5) })])
    expect(await as(null, 'select award from bpl_awards')).toHaveLength(3)
    await expect(as('bpl', 'delete from bpl_tournaments where id = $1', [ids.cup])).rejects.toThrow('HAS_HISTORY')
  })

  it('makes an archived season read-only until it is restored', async () => {
    await as('bpl', 'select bpl_archive_season($1, true)', [ids.season])
    await expect(as('bpl', "update bpl_teams set name = 'নতুন নাম' where id = $1", [ids.A])).rejects.toThrow('SEASON_ARCHIVED')
    await expect(as('bpl', "update bpl_seasons set name = 'নতুন নাম' where id = $1", [ids.season])).rejects.toThrow('SEASON_ARCHIVED')
    await expect(as('bpl', "select bpl_undo_ball($1, 'আর্কাইভ করা')", [ids.match])).rejects.toThrow('SEASON_ARCHIVED')
    await as('bpl', 'select bpl_archive_season($1, false)', [ids.season])
    await as('bpl', "update bpl_teams set name = 'নতুন নাম' where id = $1", [ids.A])
    expect((await as('bpl', 'select bpl_overview($1) as o', [ids.season]))[0].o).toMatchObject({ applications: { total: 9, approved: 8, rejected: 1 }, teams: 3, players: 8, scorers: 1 })
  })
})
