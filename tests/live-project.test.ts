import { beforeAll, describe, expect, it } from 'vitest'
import { elapsed, pointAway, project } from '@/lib/live/project'
import { eventView, matchSummary } from '@/lib/live/view'
import { asRole, createAuthUser, createDatabase } from '../supabase/local/engine.mjs'

type Row = Record<string, any>
let db: any; let admin = ''
const raw = async (sql: string, args: unknown[] = []): Promise<Row[]> => (await db.query(sql, args)).rows
const call = (sql: string, args: unknown[]): Promise<Row[]> => asRole(db, 'authenticated', admin, async (tx: any) => (await tx.query(sql, args)).rows)

async function setUp(sport: string, config: Row = {}) {
  const keys = Object.keys(config)
  const [t] = await call(`insert into tournaments (sport_key, name_bn, year, format, status${keys.map((k) => `, ${k}`).join('')}) values ($1, 'কাপ', 2026, 'league', 'ongoing'${keys.map((_, n) => `, $${n + 2}`).join('')}) returning id`, [sport, ...Object.values(config)])
  const teams = (await call("insert into teams (tournament_id, name_bn) select $1, 'দল ' || g from generate_series(1, 2) g returning id", [t.id])).map((r) => r.id as string)
  const [m] = await call('insert into matches (tournament_id, team_a_id, team_b_id) values ($1, $2, $3) returning id', [t.id, ...teams])
  await call('select start_match($1)', [m.id])
  let clock = Date.now() - 6 * 3600_000
  const same = async () => {
    const [row] = await raw('select * from match_list where id = $1', [m.id]); const events = (await raw('select * from match_events_active where match_id = $1 order by id', [m.id])).map(eventView(row))
    const db = matchSummary(row); const own = project(db, events); const time = (v: string | null) => (v ? new Date(v).getTime() : null)
    expect({ ...own, clock: { ...own.clock, startedAt: time(own.clock.startedAt) } }).toEqual({ score: db.score, sets: db.sets, phase: db.phase, period: db.period, state: db.state, clock: { ...db.clock, startedAt: time(db.clock.startedAt) } })
    return db
  }
  return {
    teams, same,
    send: async (e: Row) => { clock += 1000 * (1 + (clock % 90)); await call('select match_record_event($1, $2::jsonb)', [m.id, JSON.stringify({ client_uuid: crypto.randomUUID(), at: new Date(clock).toISOString(), ...e })]); return same() },
    undo: async () => { await call("select match_undo_event($1, 'ভুল বোতাম')", [m.id]); return same() },
  }
}
const dice = (seed: number) => (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n) }

beforeAll(async () => {
  db = await createDatabase(); admin = (await createAuthUser(db, { email: 'a@test.local', password: 'password1', user_metadata: { full_name: 'a' } })).id
  await raw("insert into user_roles (user_id, role_id) select $1, id from roles where key = 'super_admin'", [admin])
}, 60_000)

describe('the phone and the database agree', () => {
  it('on a football match that goes to a shoot-out', async () => {
    const g = await setUp('football', { half_minutes: 30 }); const roll = dice(3)
    for (const period of [1, 2, 3, 4, 5]) {
      await g.send({ kind: 'period_start', period })
      for (let n = 0; n < 9; n++) {
        const team_id = g.teams[roll(2)]; const kind = period === 5 ? ['penalty', 'penalty_missed'][roll(2)] : ['goal', 'own_goal', 'penalty', 'yellow', 'red'][roll(5)]
        await g.send({ kind, team_id, minute: 5 })
        if (period < 5 && n === 3) await g.send({ kind: 'clock_pause' }); if (period < 5 && n === 5) await g.send({ kind: 'clock_resume' })
        if (period < 5 && n === 6) await g.send({ kind: 'stoppage', value: 4 }); if (n === 7) await g.undo()
      }
      if (period < 5) for (let m = await g.same(); m.score.a !== m.score.b;) m = await g.send({ kind: 'goal', team_id: g.teams[m.score.a < m.score.b ? 0 : 1], minute: 20 })
      await g.send({ kind: 'period_end' })
    }
  }, 60_000)

  it('on badminton with deuce, the cap and undo', async () => {
    for (const [seed, config] of [[1, { game_points: 11, point_cap: 15, best_of: 5 }], [9, {}]] as const) {
      const g = await setUp('badminton', config); const roll = dice(seed); let m = await g.send({ kind: 'server', team_id: g.teams[1] })
      while (!m.state.winner) { m = await g.send({ kind: 'point', team_id: g.teams[roll(2)] }); if (!roll(12)) m = await g.undo() }
      expect(m.phase).toBe('over'); m = await g.undo(); expect(m.state.winner).toBeNull(); expect(pointAway(m)).toMatchObject({ match: true })
    }
  }, 60_000)

  it('on a general sport, by points and by sets', async () => {
    for (const [sport, config] of [['kabaddi', {}], ['volleyball', { score_by_sets: true }]] as const) {
      const g = await setUp(sport, config); const roll = dice(5)
      for (const period of [1, 2, 3]) { await g.send({ kind: 'period_start', period }); for (let n = 0; n < 12; n++) { await g.send({ kind: 'point', team_id: g.teams[roll(2)], value: 1 + roll(3) }); if (n === 6) await g.undo() } await g.send({ kind: 'period_end' }) }
    }
  }, 60_000)

  it('runs the clock from the last start', () => {
    expect(elapsed({ seconds: 60, startedAt: new Date(1000).toISOString(), stoppage: 0 }, 31_000)).toBe(90); expect(elapsed({ seconds: 60, startedAt: null, stoppage: 0 }, 31_000)).toBe(60)
  })
})
