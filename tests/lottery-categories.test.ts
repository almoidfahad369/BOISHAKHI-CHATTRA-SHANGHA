import { beforeAll, describe, expect, it } from 'vitest'
import { asRole, createAuthUser, createDatabase } from '../supabase/local/engine.mjs'

type Row = Record<string, any>
let db: any
const ids: Record<string, string> = {}
const as = (who: string | null, sql: string, args: unknown[] = []): Promise<Row[]> =>
  asRole(db, who ? 'authenticated' : 'anon', who ? ids[who] : null, async (tx: any) => (await tx.query(sql, args)).rows)
const raw = async (sql: string, args: unknown[] = []): Promise<Row[]> => (await db.query(sql, args)).rows

async function user(key: string, role?: string) {
  ids[key] = (await createAuthUser(db, { email: `${key}@test.local`, password: 'password1', user_metadata: { full_name: key } })).id
  if (role) await raw('insert into user_roles (user_id, role_id) select $1, id from roles where key = $2', [ids[key], role])
}
async function member(n: number) {
  const mobile = `017550000${String(n).padStart(2, '0')}`; const key = `m${n}`
  ids[key] = (await createAuthUser(db, { email: `${key}@test.local`, password: 'password1', user_metadata: { full_name: key, mobile } })).id
  const [area] = await raw("select id from areas where name_en = 'Rajpara'")
  const [r] = await asRole(db, 'service_role', null, async (tx: any) => (await tx.query('select submit_membership_application($1::jsonb) as r', [JSON.stringify({ user_id: ids[key], area_id: area.id, full_name_bn: `সদস্য ${n}`, full_name_en: `Member ${n}`, mobile, dob: '2001-04-14', photo_url: 'x.jpg', full_address: 'রাজপাড়া, পূর্বধলা', membership_type: 'both' })])).rows)
  ids[`${key}_id`] = r.r.id
  await as('super', 'select verify_member_area($1)', [r.r.id])
  await as('super', 'select approve_member($1)', [r.r.id])
}

const categoryOf = async (code: string) => (await raw('select id from bpl_categories where season_id = $1 and code = $2', [ids.season, code]))[0].id as string
const poolPlayers = async () => (await raw('select id, name_bn from bpl_players where season_id = $1 and team_id is null order by id', [ids.season])).map((r: Row) => r.id as string)

beforeAll(async () => {
  db = await createDatabase()
  await user('super', 'super_admin')
  await user('bpl', 'bpl_admin')
  await user('sports', 'sports_admin')
  for (let n = 1; n <= 28; n++) await member(n)

  ids.season = (await as('bpl', "insert into bpl_seasons (name, year, settings_json) values ('BPL', 2027, '{\"registration_open\": false, \"registration_deadline\": \"2026-12-01\", \"squad_max\": 10, \"team_budget\": 0}') returning id"))[0].id
  await as('bpl', 'select bpl_activate_season($1)', [ids.season])
  for (let n = 1; n <= 24; n++) ids[`p${n}`] = (await as('bpl', "select bpl_add_player($1, $2, 'all_rounder') as id", [ids.season, ids[`m${n}_id`]]))[0].id
  for (const k of ['A', 'B', 'C', 'D']) ids[k] = (await as('bpl', 'insert into bpl_teams (season_id, name, purse_budget) values ($1, $2, 0) returning id', [ids.season, `দল ${k}`]))[0].id
  // Four captains already sit with their teams, four team admins are members who never play.
  const [a, b, c, d] = [ids.A, ids.B, ids.C, ids.D]
  const pairs: [string, string][] = [[a, 'p1'], [b, 'p2'], [c, 'p3'], [d, 'p4']]
  for (const [team, p] of pairs) {
    await as('bpl', 'update bpl_teams set team_admin_id = $1 where id = $2', [ids[`m${Number(p.slice(1)) + 24}_id`], team])
    await as('bpl', 'update bpl_players set team_id = $1 where id = $2', [team, ids[p]])
    await as('bpl', 'update bpl_teams set captain_player_id = $1 where id = $2', [ids[p], team])
  }
}, 180_000)

describe('categories', () => {
  it('are saved whole, audited, and never duplicated', async () => {
    await expect(as('bpl', 'select bpl_category_save($1, $2::jsonb)', [ids.season, JSON.stringify([{ code: 'A!', label: 'এ' }])])).rejects.toThrow('INVALID_INPUT')
    await expect(as('bpl', 'select bpl_category_save($1, $2::jsonb)', [ids.season, JSON.stringify([{ code: 'A', label: '  ' }])])).rejects.toThrow('INVALID_INPUT')
    await expect(as('sports', 'select bpl_category_save($1, $2::jsonb)', [ids.season, JSON.stringify([{ code: 'A', label: 'এ' }])])).rejects.toThrow('FORBIDDEN')
    await as('bpl', 'select bpl_category_save($1, $2::jsonb)', [ids.season, JSON.stringify([{ code: 'A', label: 'এ', priority_order: 0 }, { code: 'B', label: 'বি', priority_order: 1 }, { code: 'C', label: 'সি', priority_order: 2 }])])
    const rows = await raw('select code, label, priority_order from bpl_categories where season_id = $1 order by priority_order', [ids.season])
    expect(rows).toEqual([{ code: 'A', label: 'এ', priority_order: 0 }, { code: 'B', label: 'বি', priority_order: 1 }, { code: 'C', label: 'সি', priority_order: 2 }])
    await expect(as('bpl', 'select bpl_category_save($1, $2::jsonb)', [ids.season, JSON.stringify([{ code: 'A', label: 'এ' }, { code: 'A', label: 'এ' }])])).rejects.toThrow('CATEGORY_DUP')
  })

  it('are assigned in bulk and leave an audit trail', async () => {
    const pool = await poolPlayers()
    expect(pool).toHaveLength(20)
    const a = await categoryOf('A'); const b = await categoryOf('B'); const c = await categoryOf('C')
    expect(await as('bpl', 'select bpl_category_assign($1, $2::uuid[], $3) as n', [ids.season, pool.slice(0, 8), a])).toEqual([{ n: 8 }])
    await as('bpl', 'select bpl_category_assign($1, $2::uuid[], $3) as n', [ids.season, pool.slice(8, 14), b])
    await as('bpl', 'select bpl_category_assign($1, $2::uuid[], $3) as n', [ids.season, pool.slice(14, 19), c])
    // One player is left without a category on purpose.
    const log = await raw("select action, data from lottery_audit where action like 'category%' order by id")
    expect(log.map((r: Row) => r.action)).toEqual(['category_assigned', 'category_assigned', 'category_assigned'])
    expect(log[0].data).toMatchObject({ season: ids.season, category: 'A', players: 8 })
  })
})

describe('the draw', () => {
  it('names every player who has no category and refuses to start', async () => {
    ids.session = (await as('super', 'select lottery_create($1, null) as id', [ids.season]))[0].id
    const v = (await as('super', 'select lottery_view($1, null) as v', [ids.season]))[0].v
    expect(v.offenders).toHaveLength(1)
    expect(v.categories.map((c: Row) => c.code)).toEqual(['A', 'B', 'C'])
    expect(v.pool_by_cat).toEqual([{ code: 'A', n: 8 }, { code: 'B', n: 6 }, { code: 'C', n: 5 }])
    await expect(as('super', 'select lottery_start($1)', [ids.session])).rejects.toThrow('CATEGORY_MISSING')
  })

  it('refuses a minimum that the categories cannot fill', async () => {
    const pool = await poolPlayers()
    await as('bpl', 'select bpl_category_assign($1, $2::uuid[], $3) as n', [ids.season, [pool[19]], await categoryOf('A')])
    await as('super', 'select lottery_setup($1, 2)', [ids.session])
    await expect(as('super', 'select lottery_start($1)', [ids.session])).rejects.toThrow('CATEGORY_TOO_FEW')
    await as('super', 'select lottery_setup($1, 1)', [ids.session])
  })

  it('gives every team at least one player from every category', async () => {
    await as('super', 'select lottery_start($1)', [ids.session])
    const rows = await raw('select bpl_team_id as team, category_code as cat, count(*)::int as n from lottery_assignments where session_id = $1 group by 1, 2', [ids.session])
    const teams = [ids.A, ids.B, ids.C, ids.D]
    for (const team of teams) for (const cat of ['A', 'B', 'C']) {
      const hit = rows.find((r: Row) => r.team === team && r.cat === cat)
      expect(hit?.n ?? 0).toBeGreaterThanOrEqual(1)
    }
    expect(rows.reduce((s: number, r: Row) => s + r.n, 0)).toBe(20)
    // One player, one place: no name is in two teams.
    expect((await raw('select count(distinct bpl_player_id)::int as n from lottery_assignments where session_id = $1', [ids.session]))[0].n).toBe(20)
    const v = (await as('super', 'select lottery_view($1, null) as v', [ids.season]))[0].v
    expect(v.session).toMatchObject({ status: 'running', revealed: 0, total: 20 })
    expect(v.assignments).toEqual([])
  })

  it('pauses, resumes and never draws the same name twice for one key', async () => {
    await as('super', 'select lottery_pause($1)', [ids.session])
    expect((await raw('select status from lottery_sessions where id = $1', [ids.session]))[0].status).toBe('paused')
    await expect(as('super', 'select lottery_reveal($1, 1)', [ids.session])).rejects.toThrow('INVALID_STATUS')
    await as('super', 'select lottery_resume($1)', [ids.session])
    const first = (await as('super', 'select lottery_reveal($1, 1, $2) as r', [ids.session, 'key-1']))[0].r
    expect(first.revealed).toHaveLength(1)
    const again = (await as('super', 'select lottery_reveal($1, 1, $2) as r', [ids.session, 'key-1']))[0].r
    expect(again).toEqual(first)
    expect((await raw('select count(*)::int as n from lottery_assignments where session_id = $1 and revealed_at is not null', [ids.session]))[0].n).toBe(1)
  })

  it('is public while it runs and gone when it is over', async () => {
    const live = (await as(null, 'select id, status, teams, picks, competition from public_lottery_active'))[0]
    expect(live).toMatchObject({ id: ids.session, status: 'running' })
    expect(live.teams).toHaveLength(4)
    expect(live.competition).toMatchObject({ bn: 'BPL' })
    await expect(as(null, 'select * from lottery_sessions')).rejects.toThrow('permission denied')
    await expect(as(null, 'select * from lottery_assignments')).rejects.toThrow('permission denied')
    await as('super', 'select lottery_reveal($1, 100)', [ids.session])
    expect((await raw('select status, public_visible from lottery_sessions where id = $1', [ids.session]))[0]).toEqual({ status: 'preview', public_visible: false })
    expect((await as(null, 'select count(*)::int as n from public_lottery_active'))[0].n).toBe(0)
  })

  it('keeps a manual change in the record, with a reason', async () => {
    const drawn = (await raw('select id, bpl_player_id, bpl_team_id from lottery_assignments where session_id = $1 and bpl_team_id <> $2 order by draw_no limit 1', [ids.session, ids.B]))[0]
    await expect(as('super', 'select lottery_move($1, $2, $3)', [drawn.id, ids.B, ''])).rejects.toThrow('REASON_REQUIRED')
    await as('super', 'select lottery_move($1, $2, $3)', [drawn.id, ids.B, 'কমিটির সিদ্ধান্তে বদল'])
    expect((await raw('select bpl_team_id from lottery_assignments where id = $1', [drawn.id]))[0].bpl_team_id).toBe(ids.B)
    expect((await raw("select reason from lottery_audit where action = 'moved' order by id desc limit 1"))[0].reason).toBe('কমিটির সিদ্ধান্তে বদল')
  })

  it('adds and removes a player by hand, and says so in the log', async () => {
    await member(29)
    ids.p25 = (await as('bpl', "select bpl_add_player($1, $2, 'all_rounder') as id", [ids.season, ids.m29_id]))[0].id
    await as('bpl', 'select bpl_category_assign($1, $2::uuid[], $3) as n', [ids.season, [ids.p25], await categoryOf('A')])
    await expect(as('super', 'select lottery_add($1, $2, $3, $4)', [ids.session, ids.p25, ids.A, ''])).rejects.toThrow('REASON_REQUIRED')
    await as('super', 'select lottery_add($1, $2, $3, $4)', [ids.session, ids.p25, ids.A, 'অনুপস্থিত খেলোয়াড়'])
    expect((await raw('select count(*)::int as n from lottery_assignments where session_id = $1', [ids.session]))[0].n).toBe(21)
    expect((await raw("select count(*)::int as n from lottery_audit where action = 'added'"))[0].n).toBe(1)
    const added = (await raw('select id from lottery_assignments where session_id = $1 and bpl_player_id = $2', [ids.session, ids.p25]))[0]
    await as('super', 'select lottery_remove($1, $2)', [added.id, 'ভুল এন্ট্রি'])
    expect((await raw('select count(*)::int as n from lottery_assignments where session_id = $1', [ids.session]))[0].n).toBe(20)
    expect((await raw("select count(*)::int as n from lottery_audit where action = 'removed'"))[0].n).toBe(1)
  })

  it('lets a watcher look but never touch', async () => {
    expect((await as('bpl', 'select lottery_view($1, null) as v', [ids.season]))[0].v.session.status).toBe('preview')
    expect((await as('sports', 'select lottery_view($1, null) as v', [ids.season]))[0].v.session.status).toBe('preview')
    await expect(as('bpl', 'select lottery_start($1)', [ids.session])).rejects.toThrow('FORBIDDEN')
    await expect(as('bpl', 'select lottery_reveal($1, 1)', [ids.session])).rejects.toThrow('FORBIDDEN')
    await expect(as('bpl', 'select lottery_pause($1)', [ids.session])).rejects.toThrow('FORBIDDEN')
    await expect(as('m1', 'select lottery_view($1, null)', [ids.season])).rejects.toThrow('FORBIDDEN')
  })

  it('confirms the squads and keeps the seed for the record', async () => {
    const n = (await as('super', 'select lottery_confirm($1) as n', [ids.session]))[0].n
    expect(n).toBe(20)
    expect((await raw('select count(*)::int as n from lottery_assignments a join bpl_players p on p.id = a.bpl_player_id where a.session_id = $1 and p.team_id is null', [ids.session]))[0].n).toBe(0)
    const v = (await as('super', 'select lottery_view_session($1) as v', [ids.session]))[0].v
    expect(v.session.status).toBe('confirmed')
    expect(v.session.seed).toMatch(/^[0-9a-f]{64}$/)
    expect((await as(null, 'select count(*)::int as n from public_lottery_active'))[0].n).toBe(0)
    // The finished result is public: the page under /bpl/lottery/results reads it without a login.
    const result = (await as(null, 'select id, status, picks, teams from public_lottery_results where id = $1', [ids.session]))[0]
    expect(result.status).toBe('confirmed')
    expect(result.picks).toHaveLength(20)
    expect(result.teams).toHaveLength(4)
  })
})
