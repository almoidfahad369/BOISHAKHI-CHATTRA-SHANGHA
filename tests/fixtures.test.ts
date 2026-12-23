import { describe, expect, it } from 'vitest'
import { knockout, roundRobin, schedule, seedOrder } from '@/lib/fixtures'
import { isMobile, normalizeMobile } from '@/lib/schemas'

const teams = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`)

describe('fixtures', () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 11])('round robin with %i teams: every pair meets once, one match per round', (n) => {
    const matches = roundRobin(teams(n))
    expect(matches).toHaveLength((n * (n - 1)) / 2)
    expect(new Set(matches.map((m) => [m.team_a_id, m.team_b_id].sort().join())).size).toBe(matches.length)
    for (const r of new Set(matches.map((m) => m.round))) {
      const playing = matches.filter((m) => m.round === r).flatMap((m) => [m.team_a_id, m.team_b_id])
      expect(new Set(playing).size).toBe(playing.length)
    }
  })

  it.each([2, 3, 4, 5, 6, 7, 8, 9, 13, 16, 17])('knockout with %i entries: n-1 matches and one final', (n) => {
    const matches = knockout(teams(n))
    expect(matches).toHaveLength(n - 1)
    expect(matches.filter((m) => m.stage === 'final')).toHaveLength(1)
    expect(new Set(matches.flatMap((m) => [m.team_a_id, m.team_b_id]).filter(Boolean)).size).toBe(n)
    const ids = new Set(matches.map((m) => m.id))
    for (const m of matches) if (m.next_match_id) expect(ids.has(m.next_match_id)).toBe(true)
    // Every slot is filled exactly once: either by an entry or by the winner of an earlier match.
    for (const m of matches) for (const [slot, team] of [['a', m.team_a_id], ['b', m.team_b_id]] as const) {
      expect(matches.filter((x) => x.next_match_id === m.id && x.next_slot === slot).length + (team ? 1 : 0)).toBe(1)
    }
  })

  it('keeps the top two seeds apart until the final', () => {
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6])
  })

  it('schedules in Dhaka time and starts each knockout round on a new day', () => {
    const s = schedule(knockout(teams(4)), '2026-12-24', '15:00', 4, 60, true)
    expect(s.map((m) => m.scheduled_at)).toEqual(['2026-12-24T09:00:00.000Z', '2026-12-24T10:00:00.000Z', '2026-12-25T09:00:00.000Z'])
  })
})

describe('mobile numbers', () => {
  it('accepts Bengali digits and the country code', () => {
    expect(normalizeMobile('+৮৮০১৭১১-০০০০০১')).toBe('01711000001')
    expect(isMobile('০১৭১১০০০০০১')).toBe(true)
    expect(isMobile('01211000001')).toBe(false)
  })
})
