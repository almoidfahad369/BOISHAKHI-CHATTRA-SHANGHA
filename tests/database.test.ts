import { beforeAll, describe, expect, it } from 'vitest'
import { asRole, createAuthUser, createDatabase } from '../supabase/local/engine.mjs'

type Row = Record<string, any>
let db: any
const ids: Record<string, string> = {}

const as = (who: string | null, sql: string, args: unknown[] = []): Promise<Row[]> =>
  asRole(db, who ? 'authenticated' : 'anon', who ? ids[who] : null, async (tx: any) => (await tx.query(sql, args)).rows)
const service = (sql: string, args: unknown[] = []): Promise<Row[]> => asRole(db, 'service_role', null, async (tx: any) => (await tx.query(sql, args)).rows)
const raw = async (sql: string, args: unknown[] = []): Promise<Row[]> => (await db.query(sql, args)).rows

async function user(key: string, role?: string, mobile?: string) {
  const u = await createAuthUser(db, { email: `${key}@test.local`, password: 'password1', user_metadata: { full_name: key, mobile } })
  ids[key] = u.id
  if (role) await raw('insert into user_roles (user_id, role_id) select $1, id from roles where key = $2', [u.id, role])
}

async function apply(key: string, mobile: string, areaEn = 'Rajpara', locality?: string) {
  await user(key, undefined, mobile)
  const [area] = await raw('select id from areas where name_en = $1', [areaEn])
  const [r] = await service('select submit_membership_application($1::jsonb) as r', [JSON.stringify({
    user_id: ids[key], area_id: area.id, custom_locality: locality, full_name_bn: 'রহিম উদ্দিন', full_name_en: 'Rahim Uddin', mobile, dob: '2001-04-14',
    photo_url: 'x/photo.jpg', full_address: 'রাজপাড়া, পূর্বধলা', membership_type: 'both',
  })])
  ids[`${key}_member`] = r.r.id
  return r.r
}

beforeAll(async () => {
  db = await createDatabase()
  for (const role of ['super_admin', 'executive_admin', 'sports_admin', 'tournament_admin', 'finance_admin', 'member_admin', 'content_admin']) await user(role, role)
})

describe('membership workflow', () => {
  it('seeds the ten approved areas', async () => {
    expect((await as(null, 'select name_bn from areas order by sort_order')).map((r) => r.name_bn)).toEqual([
      'পূর্বধলা', 'পূর্বধলা বাজার', 'গার্লস স্কুল রোড', 'রাজপাড়া', 'আমতলা', 'জামতলা', 'স্টেশন', 'কলেজ রোড', 'হাসপাতাল এলাকা', 'অন্যান্য'])
  })

  it('moves pending -> area_verified -> approved and issues sequential ids', async () => {
    await apply('rahim', '01711000001'); await apply('karim', '01711000002')
    await expect(as('member_admin', 'select approve_member($1)', [ids.rahim_member])).rejects.toThrow('INVALID_STATUS')
    await as('member_admin', 'select verify_member_area($1)', [ids.rahim_member])
    await as('member_admin', 'select verify_member_area($1)', [ids.karim_member])
    const [a] = await as('member_admin', 'select approve_member($1) as id', [ids.rahim_member])
    const [b] = await as('executive_admin', 'select approve_member($1) as id', [ids.karim_member])
    expect(a.id).toMatch(/^BCS-\d{4}-0001$/); expect(b.id).toMatch(/^BCS-\d{4}-0002$/)
    const outbox = await raw("select channel from notification_outbox where user_id = $1 and subject = 'সদস্যপদ অনুমোদিত'", [ids.rahim])
    expect(outbox.map((r) => r.channel)).toContain('sms')
  })

  it('requires a written note for the "Other" area and rejects inactive areas', async () => {
    const r = await apply('other', '01711000003', 'Other', 'নতুন বাজার')
    expect(r.strict).toBe(true)
    await expect(as('member_admin', 'select verify_member_area($1)', [ids.other_member])).rejects.toThrow('STRICT_NOTE_REQUIRED')
    await as('member_admin', 'select verify_member_area($1, $2)', [ids.other_member, 'ওয়ার্ড সদস্য নিশ্চিত করেছেন'])
    await as('member_admin', "update areas set is_active = false where name_en = 'Station'")
    await expect(apply('station', '01711000004', 'Station')).rejects.toThrow('AREA_INACTIVE')
    await as('member_admin', "update areas set is_active = true where name_en = 'Station'")
  })

  it('stores the rejection reason and lets the applicant resubmit', async () => {
    await expect(as('member_admin', "select reject_member($1, '')", [ids.other_member])).rejects.toThrow('REASON_REQUIRED')
    await as('member_admin', 'select reject_member($1, $2)', [ids.other_member, 'ঠিকানার প্রমাণ মেলেনি'])
    const [m] = await as('other', 'select verification_status, rejection_reason from members')
    expect(m).toEqual({ verification_status: 'rejected', rejection_reason: 'ঠিকানার প্রমাণ মেলেনি' })
    const [area] = await raw("select id from areas where name_en = 'Amtala'")
    await as('other', 'select resubmit_my_application($1, null, $2)', [area.id, 'আমতলা, পূর্বধলা'])
    expect((await as('other', 'select verification_status from members'))[0].verification_status).toBe('pending')
  })

  it('cannot be bypassed with a direct update', async () => {
    await expect(as('member_admin', "update members set verification_status = 'approved', membership_id = 'X', joined_date = now() where id = $1", [ids.other_member])).rejects.toThrow('WORKFLOW_ONLY')
  })

  it('applies restricted profile edits only after review', async () => {
    await as('rahim', "select request_profile_change('{\"full_address\":\"কলেজ রোড, পূর্বধলা\",\"membership_id\":\"BCS-1\"}'::jsonb, 'বাসা বদল')")
    const [req] = await as('member_admin', 'select * from member_change_requests')
    expect(req.changes).toEqual({ full_address: 'কলেজ রোড, পূর্বধলা' })
    await as('member_admin', 'select review_profile_change($1, true)', [req.id])
    expect((await as('rahim', 'select full_address from members'))[0].full_address).toBe('কলেজ রোড, পূর্বধলা')
  })
})

describe('row level security', () => {
  it('hides members, finance and audit data from the public and other roles', async () => {
    await expect(as(null, 'select * from members')).rejects.toThrow('permission denied')
    expect(await as('rahim', 'select id from members')).toHaveLength(1)
    expect(await as('content_admin', 'select id from members')).toHaveLength(0)
    expect(await as('member_admin', 'select id from audit_logs')).toHaveLength(0)
    expect((await as('super_admin', 'select id from audit_logs')).length).toBeGreaterThan(0)
  })

  it('stops self-promotion and unauthorised workflow calls', async () => {
    await expect(as('rahim', 'insert into user_roles (user_id, role_id) select $1, id from roles where key = $2', [ids.rahim, 'super_admin'])).rejects.toThrow('row-level security')
    await expect(as('member_admin', 'insert into user_roles (user_id, role_id) select $1, id from roles where key = $2', [ids.member_admin, 'super_admin'])).rejects.toThrow('row-level security')
    await expect(as('finance_admin', 'select approve_member($1)', [ids.other_member])).rejects.toThrow('FORBIDDEN')
    await expect(as(null, "select submit_membership_application('{}')")).rejects.toThrow('permission denied')
    await expect(as('rahim', "select notify_user($1, 'x', 'x', 'x', 'x', 'x')", [ids.karim])).rejects.toThrow('permission denied')
  })

  it('never removes the last super admin', async () => {
    await expect(as('super_admin', 'delete from user_roles where user_id = $1', [ids.super_admin])).rejects.toThrow('LAST_SUPER_ADMIN')
  })
})

describe('finance', () => {
  it('bills once per period, blocks overpayment and keeps voided receipts', async () => {
    const [plan] = await as('finance_admin', "insert into fee_plans (name_bn, amount) values ('মাসিক চাঁদা', 100) returning id")
    const gen = () => as('finance_admin', "select generate_member_fees($1, '2026-12', '2026-12-31') as n", [plan.id])
    expect((await gen())[0].n).toBe(2); expect((await gen())[0].n).toBe(0)
    const [fee] = await as('rahim', 'select * from member_fee_status')
    const pay = (amount: number) => as('finance_admin', "insert into finance_transactions (kind, category, amount, member_id, member_fee_id) values ('income', 'member_fee', $1, $2, $3) returning id, receipt_no", [amount, fee.member_id, fee.id])
    const [tx] = await pay(60)
    expect(tx.receipt_no).toMatch(/^BCS-R-\d{4}-00001$/)
    await expect(pay(50)).rejects.toThrow('OVERPAYMENT')
    await as('finance_admin', "select void_transaction($1, 'ভুল এন্ট্রি')", [tx.id])
    expect((await as('rahim', 'select paid from member_fee_status'))[0].paid).toBe('0')
    await expect(as('finance_admin', 'delete from finance_transactions')).rejects.toThrow('permission denied')
    await expect(as('rahim', "insert into finance_transactions (kind, category, amount) values ('income', 'other', 5)")).rejects.toThrow('row-level security')
  })
})

describe('cricket auction', () => {
  let t: string; let teams: string[]; let players: string[]
  beforeAll(async () => {
    const [row] = await as('tournament_admin', "insert into tournaments (sport_key, name_bn, year, format, status, budget_cap, bid_increment, squad_max, players_per_side, overs_per_innings) values ('cricket', 'টেস্ট লিগ', 2026, 't20_auction', 'registration', 10000, 500, 2, 4, 2) returning id")
    t = row.id
    teams = (await as('tournament_admin', "insert into teams (tournament_id, name_bn) values ($1, 'ক'), ($1, 'খ') returning id, purse", [t])).map((r) => { expect(r.purse).toBe(10000); return r.id })
    players = (await as('tournament_admin', "insert into tournament_players (tournament_id, name_bn, base_price, status) select $1, 'P' || g, 2000, 'available' from generate_series(1, 4) g returning id", [t])).map((r) => r.id)
    await raw('update teams set owner_user_id = $1 where id = $2', [ids.rahim, teams[0]])
  })
  const bid = (who: string, team: string, amount: number) => as(who, 'select place_bid($1, $2, $3)', [t, team, amount])

  it('enforces base price, increments, ownership and purse', async () => {
    await as('tournament_admin', 'select auction_open_player($1, $2)', [t, players[0]])
    await expect(bid('rahim', teams[0], 1500)).rejects.toThrow('BID_TOO_LOW')
    await bid('rahim', teams[0], 2000)
    await expect(bid('rahim', teams[0], 2500)).rejects.toThrow('ALREADY_LEADING')
    await expect(bid('rahim', teams[1], 2500)).rejects.toThrow('FORBIDDEN') // team without an owner
    await expect(bid('tournament_admin', teams[1], 2100)).rejects.toThrow('BID_TOO_LOW')
    await expect(bid('tournament_admin', teams[1], 10500)).rejects.toThrow('PURSE_EXCEEDED')
    await bid('tournament_admin', teams[1], 2500)
    await as('tournament_admin', "select auction_control($1, 'cancel_bid')", [t])
    expect((await as(null, 'select current_bid, current_team_id from auction_state'))[0]).toEqual({ current_bid: 2000, current_team_id: teams[0] })
  })

  it('accepts only one of two simultaneous identical bids', async () => {
    const results = await Promise.allSettled([bid('tournament_admin', teams[1], 2500), bid('tournament_admin', teams[1], 2500)])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  })

  it('updates the purse when sold, supports undo, unsold and time-up', async () => {
    await as('tournament_admin', 'select auction_close_player($1, true)', [t])
    expect((await as(null, 'select remaining, squad_count from team_summary where id = $1', [teams[1]]))[0]).toEqual({ remaining: 7500, squad_count: 1 })
    await as('tournament_admin', "select auction_control($1, 'undo_last')", [t])
    expect((await as(null, 'select remaining from team_summary where id = $1', [teams[1]]))[0].remaining).toBe(10000)
    await as('tournament_admin', 'select auction_open_player($1, $2)', [t, players[1]])
    await expect(as('tournament_admin', 'select auction_close_player($1, true)', [t])).rejects.toThrow('NO_BIDS')
    await raw("update auction_state set ends_at = now() - interval '1 second'")
    await expect(bid('rahim', teams[0], 2000)).rejects.toThrow('TIME_UP')
    await as('tournament_admin', 'select auction_close_player($1, false)', [t])
    expect((await as(null, 'select status from tournament_players where id = $1', [players[1]]))[0].status).toBe('unsold')
  })
})

describe('ball-by-ball scoring', () => {
  let t: string; let A: string; let B: string; let a: string[]; let b: string[]; let match: string; let inn: string
  const S = 'tournament_admin'
  const ball = async (runs: number, extra: string | null = null, extraRuns = 0, wicket: string | null = null, next: string | null = null, out: string | null = null) =>
    (await as(S, 'select (r).* from (select record_ball($1, $2, $3, $4, $5, $6, null, $7) r) x', [inn, runs, extra, extraRuns, wicket, out, next]))[0]
  beforeAll(async () => {
    const [row] = await as(S, "insert into tournaments (sport_key, name_bn, year, format, status, players_per_side, overs_per_innings) values ('cricket', 'স্কোর টেস্ট', 2026, 'league', 'ongoing', 4, 2) returning id"); t = row.id;
    [A, B] = (await as(S, "insert into teams (tournament_id, name_bn) values ($1, 'A'), ($1, 'B') returning id", [t])).map((r) => r.id)
    const squad = async (team: string) => (await as(S, "insert into tournament_players (tournament_id, name_bn, team_id, status) select $1, 'P' || g, $2, 'sold' from generate_series(1, 4) g returning id", [t, team])).map((r) => r.id)
    a = await squad(A); b = await squad(B)
    match = (await as(S, "insert into matches (tournament_id, team_a_id, team_b_id) values ($1, $2, $3) returning id", [t, A, B]))[0].id
    await as(S, "select start_match($1, $2, 'bat')", [match, A])
    inn = (await as(S, 'select start_innings($1, $2, $3, $4, $5) as id', [match, A, a[0], a[1], b[0]]))[0].id
  })

  it('rotates strike and counts extras correctly', async () => {
    expect((await ball(1)).striker_id).toBe(a[1])
    expect(await ball(4)).toMatchObject({ runs: 5, legal_balls: 2, striker_id: a[1] })
    expect(await ball(0, 'wide', 1)).toMatchObject({ runs: 7, legal_balls: 2, extras: 2, striker_id: a[0] })
    expect(await ball(6, 'noball')).toMatchObject({ runs: 14, legal_balls: 2, striker_id: a[0] })
    expect(await ball(0, 'legbye', 1)).toMatchObject({ runs: 15, legal_balls: 3, striker_id: a[1] })
    await expect(ball(0, 'noball', 0, 'bowled')).rejects.toThrow('INVALID_BALL')
  })

  it('brings in the next batter and ends the over', async () => {
    expect(await ball(0, null, 0, 'bowled', a[2])).toMatchObject({ wickets: 1, legal_balls: 4, striker_id: a[2], non_striker_id: a[0] })
    await expect(ball(0, null, 0, 'bowled', a[1])).rejects.toThrow('BATTER_OUT')
    await ball(2)
    expect(await ball(0)).toMatchObject({ legal_balls: 6, bowler_id: null, striker_id: a[0], runs: 17 })
    await expect(ball(1)).rejects.toThrow('SELECT_BOWLER')
    await expect(as(S, 'select set_crease($1, $2, $3, $4)', [inn, a[0], a[2], b[0]])).rejects.toThrow('CONSECUTIVE_OVER')
    await as(S, 'select set_crease($1, $2, $3, $4)', [inn, a[0], a[2], b[1]])
  })

  it('undo restores the exact previous state', async () => {
    const [before] = await raw('select runs, wickets, legal_balls, striker_id, non_striker_id, bowler_id from innings where id = $1', [inn])
    await ball(3); await as(S, 'select undo_ball($1)', [match])
    expect((await raw('select runs, wickets, legal_balls, striker_id, non_striker_id, bowler_id from innings where id = $1', [inn]))[0]).toEqual(before)
  })

  it('closes the innings, sets the target and decides the match', async () => {
    let i: Row = {}
    for (let n = 0; n < 6; n++) i = await ball(1)
    expect(i).toMatchObject({ is_closed: true, runs: 23, legal_balls: 12 })
    inn = (await as(S, 'select start_innings($1, $2, $3, $4, $5) as id', [match, B, b[0], b[1], a[0]]))[0].id
    expect((await raw('select target from innings where id = $1', [inn]))[0].target).toBe(24)
    for (let n = 0; n < 4; n++) i = await ball(6)
    expect(i).toMatchObject({ runs: 24, is_closed: true })
    const [m] = await as(null, 'select status, winner_team_id, result_type, result_margin from matches where id = $1', [match])
    expect(m).toEqual({ status: 'completed', winner_team_id: B, result_type: 'wickets', result_margin: 3 })
  })

  it('derives points, NRR and player statistics', async () => {
    const table = await as(null, 'select team_id, played, won, lost, points, nrr from points_table where tournament_id = $1 order by points desc', [t])
    // B: 24 off 4 balls = 36.0; conceded 23 off 12 balls = 11.5
    expect(table[0]).toMatchObject({ team_id: B, played: 1, won: 1, points: 2, nrr: '24.500' })
    expect(table[1]).toMatchObject({ team_id: A, lost: 1, points: 0, nrr: '-24.500' })
    const [bowler] = await as(null, 'select balls_bowled, runs_conceded, wickets, economy from player_stats where player_id = $1', [b[0]])
    // 1 + 4 + wide(2) + noball+6(7) + 2 + 0; the leg-bye is not charged to the bowler
    expect(bowler).toEqual({ balls_bowled: 6, runs_conceded: 16, wickets: 1, economy: '16.00' })
    const [bat] = await as(null, 'select runs, balls, sixes, strike_rate from player_stats where player_id = $1', [b[0]])
    expect(bat).toEqual({ runs: 24, balls: 4, sixes: 4, strike_rate: '600.00' })
  })
})

describe('football and knockouts', () => {
  it('derives the score from events and promotes winners to champion', async () => {
    const S = 'sports_admin'
    const [t] = await as(S, "insert into tournaments (sport_key, name_bn, year, format, status) values ('football', 'গোল্ডকাপ', 2026, 'knockout', 'ongoing') returning id")
    const teams = (await as(S, "insert into teams (tournament_id, name_bn) select $1, 'T' || g from generate_series(1, 4) g returning id", [t.id])).map((r) => r.id)
    const [final] = await as(S, "insert into matches (tournament_id, stage, round) values ($1, 'final', 2) returning id", [t.id])
    const semi = async (x: string, y: string, slot: string) => (await as(S, "insert into matches (tournament_id, stage, team_a_id, team_b_id, next_match_id, next_slot) values ($1, 'semi', $2, $3, $4, $5) returning id", [t.id, x, y, final.id, slot]))[0].id
    const s1 = await semi(teams[0], teams[1], 'a'); const s2 = await semi(teams[2], teams[3], 'b')
    await as(S, 'select start_match($1)', [s1])
    const event = (e: Row) => as(S, 'select match_record_event($1, $2::jsonb)', [s1, JSON.stringify({ client_uuid: crypto.randomUUID(), ...e })])
    await event({ kind: 'period_start' })
    await event({ kind: 'goal', team_id: teams[0], minute: 10 }); await event({ kind: 'own_goal', team_id: teams[1], minute: 20 }); await event({ kind: 'yellow', team_id: teams[1], minute: 30 })
    expect((await as(null, 'select score_a, score_b from matches where id = $1', [s1]))[0]).toEqual({ score_a: 2, score_b: 0 })
    await as(S, "select set_match_result($1, 'completed', $2, 'score')", [s1, teams[0]])
    await as(S, "select set_match_result($1, 'completed', $2, 'walkover')", [s2, teams[3]])
    await as(S, "select set_match_result($1, 'completed', $2, 'score')", [final.id, teams[3]])
    expect((await as(null, 'select status, champion_team_id, runner_up_team_id from tournaments where id = $1', [t.id]))[0]).toEqual({ status: 'completed', champion_team_id: teams[3], runner_up_team_id: teams[0] })
  })
})
