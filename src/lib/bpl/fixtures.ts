import { knockout, roundRobin, type FixtureMatch } from '@/lib/fixtures'

export type Draft = FixtureMatch & { group_name: string | null; slot_a: string | null; slot_b: string | null; venue: string; match_datetime: string }
export type Busy = { venue: string; teams: (string | null)[]; at: string }
type Options = { format: string; teams: string[]; legs: 1 | 2; groups: number; qualifiers: number; startDate: string; time: string; perDay: number; gapMinutes: number; slotMinutes: number; venues: string[]; busy?: Busy[] }

type Pairing = FixtureMatch & Pick<Draft, 'group_name' | 'slot_a' | 'slot_b'>
const plain = (list: FixtureMatch[], group: string | null = null): Pairing[] => list.map((m) => ({ ...m, group_name: group, slot_a: null, slot_b: null }))

/** Who meets whom. Group winners meet runners-up of another group first. */
export function pairings({ format, teams, legs, groups, qualifiers }: Pick<Options, 'format' | 'teams' | 'legs' | 'groups' | 'qualifiers'>): Pairing[] {
  if (new Set(teams).size !== teams.length || teams.length < 2) throw new Error('FIXTURE_TEAMS')
  if (format === 'round_robin') return plain(roundRobin(teams, legs), 'A')
  if (format === 'knockout') return plain(knockout(teams))
  const entries = groups * qualifiers
  if (Math.log2(entries) % 1 || teams.length < groups * Math.max(2, qualifiers)) throw new Error('FIXTURE_TEAMS')
  const letters = 'ABCD'.slice(0, groups).split('')
  const pools: string[][] = letters.map(() => [])
  teams.forEach((x, i) => { const row = Math.floor(i / groups); pools[row % 2 ? groups - 1 - (i % groups) : i % groups].push(x) })
  const league = pools.flatMap((pool, i) => plain(roundRobin(pool, legs), letters[i])).sort((a, b) => a.round - b.round)
  const last = Math.max(...league.map((m) => m.round))
  const seeds = Array.from({ length: qualifiers }, (_, place) => letters.map((g) => `${g}${place + 1}`)).flat()
  const cup = knockout(seeds).map((m) => ({ ...m, round: m.round + last, group_name: null, slot_a: m.team_a_id, slot_b: m.team_b_id, team_a_id: null, team_b_id: null }))
  return [...league, ...cup].map((m, i) => ({ ...m, match_no: i + 1 }))
}

/** Gives each match the earliest free slot: no venue is used twice, no team plays twice in a day, and a knockout round waits for the matches that feed it. */
export function planFixtures(options: Options): Draft[] {
  const { startDate, time, perDay, gapMinutes, slotMinutes, venues } = options; const day = 86_400_000
  const start = Date.parse(`${startDate}T${time}:00+06:00`); const taken: Busy[] = [...(options.busy ?? [])]; const out: Draft[] = []; let from = 0; let latest = 0
  const list = pairings(options)
  list.forEach((m, index) => {
    const before = list[index - 1]; const cup = m.stage !== 'group'
    if (cup && before && before.round !== m.round) from = latest + 1
    for (let d = from; ; d++) {
      if (d > 1000) throw new Error('VENUE_CONFLICT')
      for (let slot = 0; slot < perDay; slot++) {
        const at = start + d * day + slot * gapMinutes * 60_000
        const near = taken.filter((b) => Math.abs(Date.parse(b.at) - at) < slotMinutes * 60_000); const today = taken.filter((b) => Math.abs(Date.parse(b.at) - at) < day / 2)
        const busyTeam = [m.team_a_id, m.team_b_id].some((x) => x && today.some((b) => b.teams.includes(x)))
        const venue = venues.find((v) => !near.some((b) => b.venue.toLowerCase() === v.toLowerCase()))
        if (busyTeam || !venue) continue
        const match_datetime = new Date(at).toISOString()
        out.push({ ...m, venue, match_datetime }); taken.push({ venue, teams: [m.team_a_id, m.team_b_id], at: match_datetime }); latest = Math.max(latest, d)
        return
      }
    }
  })
  return out
}
