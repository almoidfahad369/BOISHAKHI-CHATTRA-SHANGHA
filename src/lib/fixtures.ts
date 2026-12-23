/** Pure fixture generators. Kept free of database code so that they can be tested exhaustively. */
export type FixtureMatch = {
  id: string; stage: 'group' | 'round' | 'quarter' | 'semi' | 'final'; round: number; bracket_pos: number; match_no: number
  team_a_id: string | null; team_b_id: string | null; next_match_id: string | null; next_slot: 'a' | 'b' | null
}

/** Circle method: every team meets every other team once (or twice), and plays at most once per round. */
export function roundRobin(teams: string[], legs: 1 | 2 = 1, newId: () => string = () => crypto.randomUUID()): FixtureMatch[] {
  const list: (string | null)[] = teams.length % 2 ? [...teams, null] : [...teams]
  const out: FixtureMatch[] = []
  const rounds = list.length - 1
  for (let leg = 0; leg < legs; leg++) {
    const ring = [...list]
    for (let r = 0; r < rounds; r++) {
      for (let i = 0; i < ring.length / 2; i++) {
        const pair = [ring[i], ring[ring.length - 1 - i]]
        if (!pair[0] || !pair[1]) continue
        const [a, b] = (r + leg) % 2 ? pair.reverse() : pair
        out.push({ id: newId(), stage: 'group', round: leg * rounds + r + 1, bracket_pos: i, match_no: out.length + 1, team_a_id: a, team_b_id: b, next_match_id: null, next_slot: null })
      }
      ring.splice(1, 0, ring.pop()!)
    }
  }
  return out
}

/** Standard seeding order, so that seeds 1 and 2 can only meet in the final. */
export function seedOrder(size: number): number[] {
  let order = [1]
  while (order.length < size) order = order.flatMap((s) => [s, order.length * 2 + 1 - s])
  return order
}

/** Single elimination. When the entry count is not a power of two, the top seeds get byes into round two. */
export function knockout(teams: string[], newId: () => string = () => crypto.randomUUID()): FixtureMatch[] {
  const size = 2 ** Math.ceil(Math.log2(teams.length))
  const rounds = Math.log2(size)
  const stage = (round: number) => (['final', 'semi', 'quarter'] as const)[rounds - round] ?? 'round'
  const grid: FixtureMatch[][] = Array.from({ length: rounds }, (_, r) =>
    Array.from({ length: size / 2 ** (r + 1) }, (_, pos) => ({ id: newId(), stage: stage(r + 1), round: r + 1, bracket_pos: pos, match_no: 0, team_a_id: null, team_b_id: null, next_match_id: null, next_slot: null })))
  grid.forEach((row, r) => row.forEach((m, pos) => {
    const next = grid[r + 1]?.[pos >> 1]
    if (next) { m.next_match_id = next.id; m.next_slot = pos % 2 ? 'b' : 'a' }
  }))
  const slots = seedOrder(size).map((s) => teams[s - 1] ?? null)
  const byes = new Set<string>()
  grid[0].forEach((m, pos) => {
    const [a, b] = [slots[pos * 2], slots[pos * 2 + 1]]
    if (a && b) { m.team_a_id = a; m.team_b_id = b; return }
    byes.add(m.id)
    const next = grid[1][pos >> 1]
    if (pos % 2) next.team_b_id = a ?? b
    else next.team_a_id = a ?? b
  })
  const out = grid.flat().filter((m) => !byes.has(m.id))
  out.forEach((m, i) => { m.match_no = i + 1 })
  return out
}

/** Spreads matches over days. Knockout rounds never overlap: a new round starts on a new day. */
export function schedule<M extends { round: number }>(matches: M[], startDate: string, time: string, perDay: number, minutesApart: number, splitRounds: boolean): (M & { scheduled_at: string })[] {
  const start = Date.parse(`${startDate}T${time}:00+06:00`)
  let day = 0; let slot = 0
  return matches.map((m, i) => {
    if (i > 0 && (slot >= perDay || (splitRounds && matches[i - 1].round !== m.round))) { day++; slot = 0 }
    return { ...m, scheduled_at: new Date(start + day * 86_400_000 + slot++ * minutesApart * 60_000).toISOString() }
  })
}
