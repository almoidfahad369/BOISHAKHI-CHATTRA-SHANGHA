import { beforeAll, describe, expect, it } from 'vitest'
import { asRole, createAuthUser, createDatabase } from '../supabase/local/engine.mjs'

type Row = Record<string, any>
let db: any
const ids: Record<string, string> = {}
const as = (who: string | null, sql: string, args: unknown[] = []): Promise<Row[]> =>
  asRole(db, who ? 'authenticated' : 'anon', who ? ids[who] : null, async (tx: any) => (await tx.query(sql, args)).rows)
const raw = async (sql: string, args: unknown[] = []): Promise<Row[]> => (await db.query(sql, args)).rows
const drop = (who: string, table: string, id: string, reason: string) => as(who, 'select bpl_delete($1, $2, $3)', [table, id, reason])

async function user(key: string, role?: string) {
  ids[key] = (await createAuthUser(db, { email: `${key}@test.local`, password: 'password1', user_metadata: { full_name: key } })).id
  if (role) await raw('insert into user_roles (user_id, role_id) select $1, id from roles where key = $2', [ids[key], role])
}
async function member(n: number) {
  const key = `m${n}`; const mobile = `017440000${String(n).padStart(2, '0')}`
  ids[key] = (await createAuthUser(db, { email: `${key}@test.local`, password: 'password1', user_metadata: { full_name: key, mobile } })).id
  const [area] = await raw("select id from areas where name_en = 'Rajpara'")
  const [r] = await asRole(db, 'service_role', null, async (tx: any) => (await tx.query('select submit_membership_application($1::jsonb) as r', [JSON.stringify({
    user_id: ids[key], area_id: area.id, full_name_bn: `খেলোয়াড় ${n}`, full_name_en: `Player ${n}`, mobile, dob: '2001-04-14', photo_url: 'x/photo.jpg', full_address: 'রাজপাড়া, পূর্বধলা', membership_type: 'both',
  })])).rows)
  ids[`${key}_member`] = r.r.id
  await as('super', 'select verify_member_area($1)', [r.r.id]); await as('super', 'select approve_member($1)', [r.r.id])
}

beforeAll(async () => {
  db = await createDatabase()
  await user('super', 'super_admin'); await user('bpl', 'bpl_admin'); await user('sports', 'sports_admin')
  for (let n = 1; n <= 8; n++) await member(n)
  ids.season = (await as('bpl', "insert into bpl_seasons (name, year, settings_json) values ('BPL', 2027, '{\"registration_open\": false, \"registration_deadline\": \"2026-12-01\", \"squad_max\": 10, \"team_budget\": 0}') returning id"))[0].id
  await as('bpl', 'select bpl_activate_season($1)', [ids.season])
  for (let n = 1; n <= 8; n++) ids[`p${n}`] = (await as('bpl', "select bpl_add_player($1, $2, 'batsman') as id", [ids.season, ids[`m${n}_member`]]))[0].id
  ids.t1 = (await as('bpl', "insert into bpl_teams (season_id, name, purse_budget) values ($1, 'দল এক', 0) returning id", [ids.season]))[0].id
  ids.t2 = (await as('bpl', "insert into bpl_teams (season_id, name, purse_budget) values ($1, 'দল দুই', 0) returning id", [ids.season]))[0].id
  ids.tour = (await as('bpl', "insert into bpl_tournaments (season_id, name, format, overs_per_match) values ($1, 'লিগ', 'round_robin', 20) returning id", [ids.season]))[0].id
  ids.match = (await as('bpl', "insert into bpl_matches (tournament_id, match_no, team_a_id, team_b_id) values ($1, 1, $2, $3) returning id", [ids.tour, ids.t1, ids.t2]))[0].id
}, 180_000)

describe('the delete door', () => {
  it('needs the permission and a reason', async () => {
    await expect(drop('sports', 'player', ids.p1, 'a good long reason')).rejects.toThrow('FORBIDDEN')
    await expect(drop('bpl', 'player', ids.p1, 'x')).rejects.toThrow('REASON_REQUIRED')
    await expect(drop('bpl', 'unicorn', ids.p1, 'a good long reason')).rejects.toThrow('INVALID_INPUT')
    await expect(drop('bpl', 'player', '00000000-0000-4000-8000-000000000000', 'a good long reason')).rejects.toThrow('NOT_FOUND')
    // Nothing was touched by the refused attempts.
    expect(await raw('select id from bpl_players where id = $1', [ids.p1])).toHaveLength(1)
  })

  it('takes the player out of the table instead of marking him withdrawn', async () => {
    await drop('bpl', 'player', ids.p1, 'the same member was added twice')
    expect(await raw('select id from bpl_players where id = $1', [ids.p1])).toHaveLength(0)
    expect(await raw('select availability_status from bpl_players where member_id = $1', [ids.m1_member])).toHaveLength(0)
    // His application goes with him, so the member may apply again.
    expect(await raw('select id from bpl_applications where member_id = $1', [ids.m1_member])).toHaveLength(0)
  })

  it('writes the removal to the BPL audit with the reason', async () => {
    const log = await raw("select action, reason, old_value from bpl_score_audit where action = 'player_deleted' order by id desc limit 1")
    expect(log).toHaveLength(1)
    expect(log[0].reason).toBe('the same member was added twice')
    expect(log[0].old_value.name_bn).toBe('খেলোয়াড় 1')
    expect(log[0].old_value.id).toBe(ids.p1)
  })

  it('writes the removal to the club audit as well', async () => {
    const log = await raw("select action, table_name, record_id, old_data from audit_logs where table_name = 'bpl_players' and action = 'delete' order by id desc limit 1")
    expect(log).toHaveLength(1)
    expect(log[0].record_id).toBe(ids.p1)
    expect(log[0].old_data.name_bn).toBe('খেলোয়াড় 1')
  })
})

describe('every section that holds records', () => {
  it('takes an application out', async () => {
    const app = (await raw('select id from bpl_applications where member_id = $1', [ids.m2_member]))[0].id
    await drop('bpl', 'application', app, 'the application was sent to the wrong season')
    expect(await raw('select id from bpl_applications where id = $1', [app])).toHaveLength(0)
    expect(await raw('select id from bpl_players where member_id = $1', [ids.m2_member])).toHaveLength(0)
    expect(await raw("select count(*)::int as n from bpl_score_audit where action = 'application_deleted'")).toEqual([{ n: 1 }])
    expect(await raw("select count(*)::int as n from audit_logs where table_name = 'bpl_applications' and action = 'delete' and record_id = $1", [app])).toEqual([{ n: 1 }])
  })

  it('takes a team out and releases the squad', async () => {
    ids.t3 = (await as('bpl', "insert into bpl_teams (season_id, name, purse_budget) values ($1, 'দল তিন', 0) returning id", [ids.season]))[0].id
    await raw('update bpl_players set team_id = $1 where id = $2', [ids.t3, ids.p3])
    await drop('bpl', 'team', ids.t3, 'the team was made by mistake')
    expect(await raw('select id from bpl_teams where id = $1', [ids.t3])).toHaveLength(0)
    expect((await raw('select team_id from bpl_players where id = $1', [ids.p3]))[0].team_id).toBeNull()
    expect(await raw("select count(*)::int as n from bpl_score_audit where action = 'team_deleted'")).toEqual([{ n: 1 }])
  })

  it('keeps a team that has played', async () => {
    await expect(drop('bpl', 'team', ids.t2, 'a team that has played')).rejects.toThrow('TEAM_HAS_MATCHES')
    expect(await raw('select id from bpl_teams where id = $1', [ids.t2])).toHaveLength(1)
  })

  it('takes a match out, even a played one', async () => {
    await raw("update bpl_matches set status = 'completed' where id = $1", [ids.match])
    await drop('bpl', 'match', ids.match, 'the fixture was wrong')
    expect(await raw('select id from bpl_matches where id = $1', [ids.match])).toHaveLength(0)
    expect(await raw("select count(*)::int as n from bpl_score_audit where action = 'match_deleted'")).toEqual([{ n: 1 }])
    expect(await raw("select count(*)::int as n from audit_logs where table_name = 'bpl_matches' and action = 'delete'")).toEqual([{ n: 1 }])
  })

  it('takes a tournament out with its matches', async () => {
    ids.tour2 = (await as('bpl', "insert into bpl_tournaments (season_id, name, format, overs_per_match) values ($1, 'কাপ', 'knockout', 20) returning id", [ids.season]))[0].id
    ids.match2 = (await as('bpl', "insert into bpl_matches (tournament_id, match_no, team_a_id, team_b_id) values ($1, 1, $2, $3) returning id", [ids.tour2, ids.t2, ids.t1]))[0].id
    await drop('bpl', 'tournament', ids.tour2, 'the tournament was a test')
    expect(await raw('select id from bpl_tournaments where id = $1', [ids.tour2])).toHaveLength(0)
    expect(await raw('select id from bpl_matches where id = $1', [ids.match2])).toHaveLength(0)
  })

  it('takes a category out and the players lose it', async () => {
    await as('bpl', 'select bpl_category_save($1, $2::jsonb)', [ids.season, JSON.stringify([{ code: 'A', label: 'এক' }, { code: 'B', label: 'দুই' }])])
    const cat = (await raw('select id from bpl_categories where season_id = $1 and code = $2', [ids.season, 'B']))[0].id
    await raw('update bpl_players set category_id = $1 where id = $2', [cat, ids.p4])
    await drop('bpl', 'category', cat, 'the category was not needed')
    expect(await raw('select id from bpl_categories where id = $1', [cat])).toHaveLength(0)
    expect((await raw('select category_id from bpl_players where id = $1', [ids.p4]))[0].category_id).toBeNull()
    expect(await raw("select count(*)::int as n from bpl_score_audit where action = 'category_deleted'")).toEqual([{ n: 1 }])
    expect(await raw("select count(*)::int as n from audit_logs where table_name = 'bpl_categories' and action = 'delete'")).toEqual([{ n: 1 }])
  })

  it('takes a scorer out of the register and off the role', async () => {
    await user('scorer1')
    await as('super', 'select bpl_enrol_scorer($1)', [ids.scorer1])
    expect(await raw('select id from bpl_scorers where user_id = $1', [ids.scorer1])).toHaveLength(2)
    await drop('super', 'scorer', ids.scorer1, 'the duty is over')
    expect(await raw('select id from bpl_scorers where user_id = $1', [ids.scorer1])).toHaveLength(0)
    expect(await raw("select user_id from user_roles where user_id = $1 and role_id = (select id from roles where key = 'match_scorer')", [ids.scorer1])).toHaveLength(0)
    expect(await raw("select count(*)::int as n from bpl_score_audit where action = 'scorer_deleted'")).toEqual([{ n: 1 }])
  })

  it('leaves an archived season alone', async () => {
    await as('bpl', 'select bpl_archive_season($1, true)', [ids.season])
    await expect(drop('bpl', 'player', ids.p5, 'a player of an archived season')).rejects.toThrow('SEASON_ARCHIVED')
    expect(await raw('select id from bpl_players where id = $1', [ids.p5])).toHaveLength(1)
    await as('bpl', 'select bpl_archive_season($1, false)', [ids.season])
  })

  it('takes the whole season out', async () => {
    await drop('bpl', 'season', ids.season, 'the season was made by mistake')
    expect(await raw('select id from bpl_seasons where id = $1', [ids.season])).toHaveLength(0)
    expect(await raw('select id from bpl_players where season_id = $1', [ids.season])).toHaveLength(0)
    expect(await raw('select id from bpl_applications where season_id = $1', [ids.season])).toHaveLength(0)
    expect(await raw('select id from bpl_teams where season_id = $1', [ids.season])).toHaveLength(0)
    expect(await raw('select id from bpl_tournaments where season_id = $1', [ids.season])).toHaveLength(0)
    expect(await raw('select id from bpl_settings where season_id = $1', [ids.season])).toHaveLength(0)
    expect(await raw('select id from bpl_categories where season_id = $1', [ids.season])).toHaveLength(0)
    expect(await raw("select count(*)::int as n from bpl_score_audit where action = 'season_deleted'")).toEqual([{ n: 1 }])
    expect(await raw("select count(*)::int as n from audit_logs where table_name = 'bpl_seasons' and action = 'delete'")).toEqual([{ n: 1 }])
  })
})
