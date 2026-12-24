import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { applyBall, applyCrease, type Live } from '@/lib/bpl/engine'
import { pairings, planFixtures } from '@/lib/bpl/fixtures'
import { createOutbox, pendingEntries, type Entry } from '@/lib/bpl/outbox'
import { scorecard } from '@/lib/bpl/scorecard'
import { createAuthUser, createDatabase, asRole } from '../supabase/local/engine.mjs'

type Row = Record<string, any>
const teams = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`)

describe('the phone and the database agree', () => {
  let db: any; let admin = ''; let match = ''; const squad: Record<string, string[]> = {}; const side: string[] = []
  const raw = async (sql: string, args: unknown[] = []): Promise<Row[]> => (await db.query(sql, args)).rows
  const call = (sql: string, args: unknown[]): Promise<Row[]> => asRole(db, 'authenticated', admin, async (tx: any) => (await tx.query(sql, args)).rows)

  beforeAll(async () => {
    db = await createDatabase(); admin = (await createAuthUser(db, { email: 'a@test.local', password: 'password1', user_metadata: { full_name: 'a' } })).id
    await raw("insert into user_roles (user_id, role_id) select $1, id from roles where key = 'super_admin'", [admin])
    const [{ id: area }] = await raw("select id from areas where name_en = 'Rajpara'"); const [{ id: season }] = await raw("insert into bpl_seasons (name, year, is_active) values ('BPL', 2026, true) returning id")
    for (const name of ['A', 'B']) { const [x] = await raw('insert into bpl_teams (season_id, name, purse_budget) values ($1, $2, 0) returning id', [season, `Team ${name}`]); side.push(x.id); squad[x.id] = [] }
    for (let n = 0; n < 22; n++) {
      const mobile = `017330000${String(n).padStart(2, '0')}`; const user = (await createAuthUser(db, { email: `${n}@test.local`, password: 'password1', user_metadata: { full_name: `${n}`, mobile } })).id
      const [{ r: made }] = await asRole(db, 'service_role', null, async (tx: any) => (await tx.query('select submit_membership_application($1::jsonb) as r', [JSON.stringify({ user_id: user, area_id: area, full_name_bn: `খেলোয়াড় ${n}`, full_name_en: `Player ${n}`, mobile, dob: '2001-04-14', photo_url: 'x.jpg', full_address: 'রাজপাড়া, পূর্বধলা', membership_type: 'both' })])).rows)
      await call('select verify_member_area($1)', [made.id]); await call('select approve_member($1)', [made.id])
      const [a] = await raw("insert into bpl_applications (member_id, season_id, playing_role) select id, $2, 'all_rounder' from members where user_id = $1 returning id", [user, season])
      await call('select bpl_review_applications($1, true)', [[a.id]])
      const [p] = await raw('update bpl_players set team_id = $2 where application_id = $1 returning id', [a.id, side[n % 2]]); squad[side[n % 2]].push(p.id)
    }
    const [t] = await raw("insert into bpl_tournaments (season_id, name, format, overs_per_match) values ($1, 'কাপ', 'round_robin', 12) returning id", [season])
    match = (await raw('insert into bpl_matches (tournament_id, team_a_id, team_b_id) values ($1, $2, $3) returning id', [t.id, side[0], side[1]]))[0].id
    await call("select bpl_start_match($1, $2, 'bat')", [match, side[0]])
  }, 90_000)

  it('after every ball of a full match', async () => {
    let seed = 7; const random = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n) }; let count = 0
    for (const [bat, bowl] of [[side[0], side[1]], [side[1], side[0]]]) {
      const [b1, b2] = squad[bowl]; const batters = [...squad[bat]]
      const [{ s: first }] = await call('select bpl_start_innings($1, $2, $3, $4, $5) as s', [match, bat, batters[0], batters[1], b1]); let next = 2
      let live: Live = { innings: first.innings, balls: [] }
      while (!live.innings.is_closed) {
        if (!live.innings.bowler_id) {
          const bowler_id = live.balls.at(-1)!.bowler_id === b1 ? b2 : b1; const [{ s }] = await call('select bpl_end_over($1, $2) as s', [match, bowler_id]); live = applyCrease(live, { bowler_id }); expect(live.innings.striker_id).toBe(s.innings.striker_id)
        }
        const kind = random(14); const p: Row = { client_uuid: crypto.randomUUID(), runs: 0, extra_type: null, extra_runs: 0 }
        if (kind === 0) Object.assign(p, { extra_type: 'wide', extra_runs: random(3) }); else if (kind === 1) Object.assign(p, { extra_type: 'noball', runs: random(5) }); else if (kind === 2) Object.assign(p, { extra_type: ['bye', 'legbye'][random(2)], extra_runs: 1 + random(3) })
        else if (kind === 3) Object.assign(p, { wicket_type: 'bowled', next_batter_id: batters[next++] ?? null })
        else if (kind === 4) Object.assign(p, { wicket_type: 'run_out', runs: random(3), dismissed_id: random(2) ? live.innings.striker_id : live.innings.non_striker_id, next_batter_id: batters[next++] ?? null })
        else if (kind === 5) { const hurt = !random(2); if (hurt) batters.push(live.innings.striker_id); Object.assign(p, { extra_type: 'dead', wicket_type: hurt ? 'retired_hurt' : 'retired_out', dismissed_id: live.innings.striker_id, next_batter_id: batters[next++] ?? null }) }
        else if (kind === 6) Object.assign(p, { wicket_type: 'other', runs: random(2), dismissed_id: live.innings.non_striker_id, next_batter_id: batters[next++] ?? null })
        else p.runs = [0, 1, 1, 2, 3, 4, 6][random(7)]
        const [{ s }] = await call('select bpl_record_ball($1, $2::jsonb) as s', [match, JSON.stringify(p)]); live = applyBall(live, p, true); count++
        for (const key of ['total_runs', 'wickets', 'legal_balls', 'striker_id', 'non_striker_id', 'bowler_id', 'is_closed']) expect([key, live.innings[key]]).toEqual([key, s.innings[key]])
        for (const key of ['seq', 'over_no', 'ball_no', 'batsman_id', 'runs', 'extra_type', 'extra_runs', 'wicket_type', 'dismissed_id']) expect([key, live.balls.at(-1)![key]]).toEqual([key, s.ball[key]])
        expect(applyBall(live, p, true)).toEqual(live)
      }
      const card = scorecard(live.innings, live.balls); const extras = live.balls.reduce((n, b) => n + b.extra_runs, 0)
      expect(card.batting.reduce((n, b) => n + b.runs, 0) + extras).toBe(live.innings.total_runs); expect(card.fall).toHaveLength(live.innings.wickets)
      expect(card.bowling.reduce((n, b) => n + b.balls, 0)).toBe(live.innings.legal_balls)
    }
    expect(count).toBeGreaterThan(60)
    const [m] = await raw('select status, result_json from bpl_matches where id = $1', [match]); expect(m.status).toBe('completed'); expect(m.result_json.type).toBeTruthy()
  }, 90_000)
})

describe('outbox', () => {
  const store = () => { const data = new Map<string, string>(); return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v) }, removeItem: (k: string) => { data.delete(k) }, data } }
  const entry = (id: string): Entry => ({ id, path: 'balls', body: { client_uuid: id } }); const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms)
  afterEach(() => { vi.useRealTimers() })

  it('keeps balls through a lost connection and a closed browser, then sends them in order', async () => {
    vi.useFakeTimers(); const storage = store(); let online = false; const got: string[] = []
    const send = async (e: Entry) => { if (!online) throw new TypeError('fetch failed'); got.push(e.id); return { ok: true as const } }; const options = { key: 'k', storage, send, onSent: () => {}, onDropped: () => {} }
    const first = createOutbox(options); first.add(entry('1')); first.add(entry('2')); await tick(); expect(first.get().offline).toBe(true); first.stop()
    const second = createOutbox(options); second.start(); second.add(entry('3')); await tick(); expect(second.get().entries.map((e) => e.id)).toEqual(['1', '2', '3'])
    online = true; await tick(4000); expect(got).toEqual(['1', '2', '3']); expect(second.get().offline).toBe(false); expect(storage.data.size).toBe(0)
    await tick(15_000); expect(second.get().entries).toEqual([])
  })
  it('stops at a refused ball when others wait behind it, and drops a single refused ball', async () => {
    vi.useFakeTimers(); const dropped = vi.fn(); let locked = true; const send = async () => (locked ? { ok: false as const, code: 'MATCH_LOCKED', error: 'locked' } : { ok: true as const }); const box = createOutbox({ key: 'k', send, onSent: () => {}, onDropped: dropped })
    box.add(entry('1')); await tick(); expect(dropped).toHaveBeenCalledWith('locked'); expect(box.get().entries).toEqual([])
    box.add(entry('2')); box.add(entry('3')); await tick(); expect(box.get().refused).toBe('locked'); expect(box.get().entries).toHaveLength(2)
    locked = false; box.retry(); await tick(); expect(box.get().entries.every((e) => e.done)).toBe(true); box.stop()
  })
  it('shows only entries the page does not have yet', () => {
    const list: Entry[] = [entry('1'), { id: 'o', path: 'end-over', body: { bowler_id: 'x' }, done: true }, entry('2'), entry('3')]
    expect(pendingEntries(list, [{ client_uuid: '1' }], 'x').map((e) => e.id)).toEqual(['2', '3']); expect(pendingEntries(list, [{ client_uuid: '1' }], null).map((e) => e.id)).toEqual(['o', '2', '3']); expect(pendingEntries(list, [{ client_uuid: '2' }], null).map((e) => e.id)).toEqual(['3'])
  })
})

describe('BPL fixtures', () => {
  const base = { teams: teams(6), legs: 1 as const, groups: 2, qualifiers: 2, startDate: '2027-01-01', time: '09:00', perDay: 2, gapMinutes: 180, slotMinutes: 180, venues: ['মাঠ ১', 'মাঠ ২'] }
  it('round robin: every pair meets once per leg', () => {
    for (const n of [2, 5, 6, 9]) { const pairs = pairings({ ...base, format: 'round_robin', teams: teams(n) }).map((m) => [m.team_a_id, m.team_b_id].sort().join()); expect(pairs).toHaveLength((n * (n - 1)) / 2); expect(new Set(pairs).size).toBe(pairs.length) }
    expect(pairings({ ...base, format: 'round_robin', legs: 2 })).toHaveLength(30)
  })
  it('knockout: one match fewer than teams, ending in one final', () => { for (const n of [2, 5, 8, 13]) { const list = pairings({ ...base, format: 'knockout', teams: teams(n) }); expect(list).toHaveLength(n - 1); expect(list.filter((m) => m.stage === 'final')).toHaveLength(1) } })
  it('groups then knockout: winners avoid the runner-up of their own group', () => {
    const list = pairings({ ...base, format: 'group_knockout', teams: teams(8) }); const cup = list.filter((m) => m.stage !== 'group'); expect(list.length - cup.length).toBe(12); expect(cup).toHaveLength(3)
    for (const m of cup.filter((x) => x.slot_a && x.slot_b)) expect(m.slot_a![0]).not.toBe(m.slot_b![0])
    expect(() => pairings({ ...base, format: 'group_knockout', teams: teams(3) })).toThrow('FIXTURE_TEAMS')
  })
  it('never books a venue or a team twice, also against matches of other tournaments', () => {
    const busy = [{ venue: 'মাঠ ১', teams: ['t1', 'z'], at: '2027-01-01T03:00:00Z' }]
    for (const format of ['round_robin', 'knockout', 'group_knockout']) {
      const all = [...busy, ...planFixtures({ ...base, format, teams: teams(8), busy }).map((m) => ({ venue: m.venue, teams: [m.team_a_id, m.team_b_id], at: m.match_datetime }))]
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (Math.abs(Date.parse(a.at) - Date.parse(b.at)) >= 180 * 60_000) return; expect(a.venue).not.toBe(b.venue); expect(a.teams.some((x) => x && b.teams.includes(x))).toBe(false) }))
    }
  })
})
