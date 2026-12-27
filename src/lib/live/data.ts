import 'server-only'
import { cache } from 'react'
import { rows } from '@/lib/bpl/data'
import { publicDb } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'
import { asBplBall, asBplInnings, bplSummary, cricketView, eventView, matchSummary, playerView, type LiveSummary, type LiveView, type LotteryPublic } from './view'

/** Everything here is read as an anonymous visitor, so nothing private can slip into a public answer. */
const SLUG = /^(bpl|match)-[0-9a-f]{10}$/

/** Live matches, BPL first, then the others in the order they started. */
export const getActive = cache(async (): Promise<LiveSummary[]> => {
  const client = publicDb()
  const [bpl, other] = await Promise.all([client.from('bpl_match_list').select('*').eq('status', 'live').order('match_datetime').limit(20), client.from('match_list').select('*').eq('status', 'live').order('started_at').limit(20)])
  return [...rows(bpl).map(bplSummary), ...rows(other).map(matchSummary)]
})

export const getLive = cache(async (slug: string): Promise<LiveView | null> => {
  if (!SLUG.test(slug)) return null
  const client = publicDb(); const bpl = slug.startsWith('bpl-')
  const m = rows(await client.from(bpl ? 'bpl_match_list' : 'match_list').select('*').eq('public_slug', slug).limit(1))[0]; if (!m) return null
  const teams = [m.team_a_id, m.team_b_id].filter(Boolean) as string[]; const none = Promise.resolve({ data: [] as Row[], error: null })
  if (bpl) {
    const [innings, balls, players] = await Promise.all([client.from('bpl_innings').select('*').eq('match_id', m.id).order('number'), client.from('bpl_balls').select('*').eq('match_id', m.id).eq('is_undone', false).order('seq').limit(1000), teams.length ? client.from('bpl_players').select('*').in('team_id', teams).order('jersey_no') : none])
    return cricketView(bplSummary(m), m, rows(innings), rows(balls), rows(players), (p) => p.is_captain)
  }
  const [players, sides] = await Promise.all([teams.length ? client.from('tournament_players').select('*').in('team_id', teams).order('jersey_no') : none, teams.length ? client.from('teams').select('id, captain_player_id').in('id', teams) : none])
  const captains = new Set(rows(sides).map((t) => t.captain_player_id)); const squad = rows(players)
  if (m.engine === 'cricket') {
    const [innings, balls] = await Promise.all([client.from('innings').select('*').eq('match_id', m.id).order('number'), client.from('deliveries').select('*').eq('match_id', m.id).order('id').limit(1000)])
    return cricketView(matchSummary(m), m, rows(innings).map(asBplInnings), rows(balls).map(asBplBall), squad, (p) => captains.has(p.id))
  }
  const events = rows(await client.from('match_events_active').select('*').eq('match_id', m.id).order('id').limit(1000))
  return { ...matchSummary(m), cards: [], balls: [], events: events.map(eventView(m)), players: squad.map((p) => playerView(p, captains.has(p.id))) }
})

// ---------- competitions ----------
export type Kind = 'bpl' | 'football' | 'badminton' | 'other'
export const KINDS: Kind[] = ['bpl', 'football', 'badminton', 'other']

/** One public tournament. A BPL row is an inner tournament; its parent season is kept separately. */
export type Competition = {
  type: Kind; id: string; name_bn: string; name_en: string; year: number
  sport_key: string; sport_bn: string; sport_en: string; engine: string; status: string; format: string | null
  application_deadline: string | null; applications_open: boolean; banner_url: string | null; rules_bn: string; rules_en: string
  description_bn: string; description_en: string
  team_count: number; match_count: number; tournament_count: number
  tournament_names_bn: string | null; tournament_names_en: string | null
  start_date: string | null; end_date: string | null
  champion_bn: string | null; champion_en: string | null; runner_bn: string | null; runner_en: string | null
  best_bn: string | null; best_en: string | null; venue_bn: string | null; venue_en: string | null
  season_id: string | null; season_name_bn: string | null; season_name_en: string | null; tournament_id: string | null
}

/** BPL links open the season page with the inner tournament selected; other sports keep their existing route. */
export const competitionHref = (c: { type: string; id: string; season_id?: string | null }) => {
  if (c.type !== 'bpl') return `/tournaments/${c.id}`
  const season = c.season_id ?? c.id
  return c.season_id && c.season_id !== c.id ? `/bpl?season=${season}&tournament=${c.id}` : `/bpl?season=${season}`
}

const seasonCompetition = (row: Row): Competition => ({ ...row, season_id: row.id, season_name_bn: row.name_bn, season_name_en: row.name_en, tournament_id: null }) as Competition

export const getCompetitions = cache(async (kind?: Kind): Promise<Competition[]> => {
  let q = publicDb().from('competitions').select('*').neq('status', 'draft'); if (kind) q = q.eq('type', kind)
  return rows(await q.order('year', { ascending: false })) as Competition[]
})

/** The season-level projection is only for the dedicated BPL page and old season links. */
export const getBplSeasons = cache(async (): Promise<Competition[]> => {
  const list = rows(await publicDb().from('bpl_season_list').select('*').order('year', { ascending: false }))
  // A newly created inner tournament is public even while its parent season
  // is still a draft. Keep that parent reachable, but hide empty drafts.
  return list.filter((season) => season.status !== 'draft' || season.tournament_count > 0).map(seasonCompetition)
})

/** Every inner BPL tournament, optionally restricted to one season. */
export const getBplTournaments = cache(async (seasonId?: string): Promise<Competition[]> =>
  (await getCompetitions('bpl')).filter((x) => !seasonId || x.season_id === seasonId))

export const getCompetition = cache(async (kind: string, id: string): Promise<Competition | null> => {
  const client = publicDb()
  const row = rows(await client.from('competitions').select('*').eq('type', kind).eq('id', id).neq('status', 'draft').limit(1))[0]
  if (row) return row as Competition
  if (kind === 'bpl') {
    const season = rows(await client.from('bpl_season_list').select('*').eq('id', id).limit(1))[0]
    if (season && (season.status !== 'draft' || season.tournament_count > 0)) return seasonCompetition(season)
  }
  return null
})

/** Resolve either public identity without confusing a season UUID with an inner tournament UUID. */
type BplScope = { seasonId: string; tournamentId: string | null }
const bplScope = cache(async (id: string): Promise<BplScope | null> => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null
  const client = publicDb()
  const inner = rows(await client.from('competitions').select('id, season_id').eq('type', 'bpl').eq('id', id).limit(1))[0]
  if (inner?.season_id) return { seasonId: inner.season_id, tournamentId: inner.id }
  const season = rows(await client.from('bpl_season_list').select('id').eq('id', id).limit(1))[0]
  return season ? { seasonId: season.id, tournamentId: null } : null
})

/** The matches that come next and the results that came last, of every competition, BPL included. */
export async function getMatchHighlights(limit = 3): Promise<{ next: LiveSummary[]; last: LiveSummary[] }> {
  const client = publicDb(); const now = new Date().toISOString()
  const [bplNext, bplLast, next, last] = await Promise.all([
    client.from('bpl_match_list').select('*').eq('status', 'scheduled').gte('match_datetime', now).order('match_datetime').limit(limit),
    client.from('bpl_match_list').select('*').in('status', ['completed', 'locked']).order('completed_at', { ascending: false }).limit(limit),
    client.from('match_list').select('*').eq('status', 'scheduled').gte('scheduled_at', now).order('scheduled_at').limit(limit),
    client.from('match_list').select('*').eq('status', 'completed').order('completed_at', { ascending: false }).limit(limit),
  ])
  const soon = [
    ...rows(bplNext).map((r) => ({ at: r.match_datetime as string | null, view: bplSummary(r) })),
    ...rows(next).map((r) => ({ at: r.scheduled_at as string | null, view: matchSummary(r) })),
  ].sort((a, b) => (Date.parse(a.at ?? '') || Infinity) - (Date.parse(b.at ?? '') || Infinity)).slice(0, limit)
  const done = [
    ...rows(bplLast).map((r) => ({ at: r.completed_at as string | null, view: bplSummary(r) })),
    ...rows(last).map((r) => ({ at: r.completed_at as string | null, view: matchSummary(r) })),
  ].sort((a, b) => (Date.parse(b.at ?? '') || 0) - (Date.parse(a.at ?? '') || 0)).slice(0, limit)
  return { next: soon.map((x) => x.view), last: done.map((x) => x.view) }
}

export async function getFixtures(kind: Kind, id: string): Promise<LiveSummary[]> {
  const client = publicDb()
  if (kind !== 'bpl') return rows(await client.from('match_list').select('*').eq('tournament_id', id).order('scheduled_at', { nullsFirst: false }).order('match_no').limit(500)).map(matchSummary)
  const scope = await bplScope(id); if (!scope) return []
  let q = client.from('bpl_match_list').select('*')
  q = scope.tournamentId ? q.eq('tournament_id', scope.tournamentId) : q.eq('season_id', scope.seasonId)
  return rows(await q.order('match_datetime', { nullsFirst: false }).order('match_no').limit(500)).map(bplSummary)
}

export type Standing = { team: string; bn: string; en: string; short: string; color: string; logo: string | null; group: string; place: number; played: number; won: number; lost: number; drawn: number; points: number; nrr: number | null; forGoals: number; against: number }
export async function getStandings(kind: Kind, id: string): Promise<Standing[]> {
  const client = publicDb()
  if (kind === 'bpl') {
    const scope = await bplScope(id); if (!scope) return []
    let q = client.from('bpl_points_list').select('*')
    q = scope.tournamentId ? q.eq('tournament_id', scope.tournamentId) : q.eq('season_id', scope.seasonId)
    return rows(await q.order('tournament_id').order('group_name').order('place')).map((p) => ({ team: p.team_id, bn: p.name, en: p.name_en || p.name, short: p.short_name, color: p.color, logo: p.logo_url, group: `${p.tournament_name}${p.group_name && p.group_name !== 'A' ? ` ${p.group_name}` : ''}`, place: p.place, played: p.played, won: p.won, lost: p.lost, drawn: p.tie, points: p.points, nrr: Number(p.nrr), forGoals: 0, against: 0 }))
  }
  const list = rows(await client.from('points_table').select('*').eq('tournament_id', id)); const seen = new Map<string, number>()
  return list.sort((x, y) => String(x.group_name ?? '').localeCompare(String(y.group_name ?? '')) || y.points - x.points || (kind === 'football' ? 0 : y.nrr - x.nrr) || y.gd - x.gd || y.gf - x.gf || y.won - x.won).map((p) => {
    const group = p.group_name ?? ''; const place = (seen.get(group) ?? 0) + 1; seen.set(group, place)
    return { team: p.team_id, bn: p.name_bn, en: p.name_en || p.name_bn, short: p.short_name, color: p.color, logo: p.logo_url, group, place, played: p.played, won: p.won, lost: p.lost, drawn: p.tied, points: p.points, nrr: Number(p.nrr), forGoals: p.gf, against: p.ga }
  })
}

export const BOARDS = { bpl: ['runs', 'wickets', 'sixes', 'catches'], football: ['goals', 'assists', 'yellows', 'reds'], badminton: ['points'], other: ['points', 'runs', 'wickets'] } as const
export type Leader = { id: string; bn: string; en: string; teamBn: string; teamEn: string; color: string; value: number; note: Record<string, number | null> }
export async function getLeaderboards(kind: Kind, id: string, limit = 10): Promise<Record<string, Leader[]>> {
  const client = publicDb(); const out: Record<string, Leader[]> = {}
  const scope = kind === 'bpl' ? await bplScope(id) : null
  if (kind === 'bpl' && !scope) return Object.fromEntries(BOARDS.bpl.map((board) => [board, []]))
  await Promise.all(BOARDS[kind].map(async (board) => {
    const q = kind === 'bpl'
      ? client.from(scope!.tournamentId ? 'bpl_tournament_leaders' : 'bpl_leaders').select('*').eq(scope!.tournamentId ? 'tournament_id' : 'season_id', scope!.tournamentId ?? scope!.seasonId)
      : client.from('player_stats').select('*').eq('tournament_id', id)
    const list = rows(await q.gt(board, 0).order(board, { ascending: false }).limit(limit))
    out[board] = list.map((p) => ({ id: p.player_id, bn: p.name_bn, en: p.name_en || p.name_bn, teamBn: p.team_name ?? p.team_bn ?? '', teamEn: p.team_name_en || p.team_en || p.team_name || p.team_bn || '', color: p.color ?? '#0B6E2E', value: p[board], note: { strike_rate: p.strike_rate === null || p.strike_rate === undefined ? null : Number(p.strike_rate), economy: p.economy === null || p.economy === undefined ? null : Number(p.economy), average: p.average === null || p.average === undefined ? null : Number(p.average) } }))
  }))
  return out
}

export type Squad = { id: string; bn: string; en: string; short: string; color: string; logo: string | null; admin: { bn: string; en: string; plays: string | null } | null; players: { id: string; bn: string; en: string; role: string; jersey: number | null; captain: boolean; keeper: boolean; admin: boolean }[] }
export async function getSquads(kind: Kind, id: string): Promise<Squad[]> {
  const client = publicDb(); const bpl = kind === 'bpl'; const scope = bpl ? await bplScope(id) : null
  if (bpl && !scope) return []
  let teams: Row[]
  if (!bpl) teams = rows(await client.from('teams').select('*').eq('tournament_id', id).order('created_at'))
  else {
    const seasonTeams = async () => rows(await client.from('bpl_teams').select('*').eq('season_id', scope!.seasonId).is('deleted_at', null).order('created_at'))
    if (!scope!.tournamentId) teams = await seasonTeams()
    else {
      const [matches, points] = await Promise.all([
        client.from('bpl_matches').select('team_a_id, team_b_id').eq('tournament_id', scope!.tournamentId),
        client.from('bpl_points_table').select('team_id').eq('tournament_id', scope!.tournamentId),
      ])
      const participantIds = [...new Set([...rows(matches).flatMap((m) => [m.team_a_id, m.team_b_id]), ...rows(points).map((p) => p.team_id)].filter((x): x is string => !!x))]
      // A season squad is not automatically a tournament squad. Until this
      // tournament has fixtures or a points-table entry, its squad is empty;
      // the season overview still exposes every active season team above.
      teams = participantIds.length
        ? rows(await client.from('bpl_teams').select('*').in('id', participantIds).is('deleted_at', null).order('created_at'))
        : []
    }
  }
  if (!teams.length) return []; const ids = teams.map((t) => t.id)
  const [players, admins] = await Promise.all([client.from(bpl ? 'bpl_players' : 'tournament_players').select('*').in('team_id', ids).order('jersey_no').order('name_bn'), client.from('public_team_admins').select('*').in('team_id', ids)])
  return teams.map((t) => {
    const squad = rows(players).filter((p) => p.team_id === t.id); const admin = rows(admins).find((x) => x.team_id === t.id); const plays = t.team_admin_id ? squad.find((p) => p.member_id === t.team_admin_id) : undefined
    return { id: t.id, bn: t.name ?? t.name_bn, en: t.name_en || t.name || t.name_bn, short: t.short_name, color: t.color, logo: t.logo_url, admin: admin ? { bn: admin.name_bn, en: admin.name_en || admin.name_bn, plays: plays?.id ?? null } : null,
      players: squad.map((p) => ({ id: p.id, bn: p.name_bn, en: p.name_en || p.name_bn, role: p.playing_role ?? p.role, jersey: p.jersey_no, captain: p.is_captain ?? t.captain_player_id === p.id, keeper: p.is_wicketkeeper ?? p.role === 'wicket_keeper', admin: p.id === plays?.id })) }
  })
}

export type PublicSponsor = { id: string; name: string; logo_url: string | null; website: string | null }
export const getSponsors = cache(async (where: 'bpl' | 'tournaments') => rows(await publicDb().from('public_sponsors').select('id, name, logo_url, website').eq(where === 'bpl' ? 'on_bpl' : 'on_tournaments', true).order('sort_order').order('name').limit(40)) as PublicSponsor[])
export const getGallery = cache(async (category: string) => rows(await publicDb().from('gallery_items').select('id, kind, title_bn, title_en, media_url, taken_on').eq('category', category).order('taken_on', { ascending: false }).limit(12)))
export const getBplAwards = cache(async (season: string) => {
  const list = rows(await publicDb().from('bpl_awards').select('award, team_id').eq('season_id', season).in('award', ['champion', 'runner_up'])); if (!list.length) return {}
  const teams = rows(await publicDb().from('bpl_teams').select('id, name, name_en').in('id', list.map((a) => a.team_id))); const find = (award: string) => { const x = teams.find((team) => team.id === list.find((a) => a.award === award)?.team_id); return x ? { name_bn: x.name as string, name_en: x.name_en as string } : undefined }
  return { champion: find('champion'), runner: find('runner_up') }
})

// ---------- the lottery, as visitors see it ----------
/** Only a running or paused draw is public. When it ends, this returns nothing at all. */
export const getActiveLottery = cache(async (): Promise<LotteryPublic[]> => {
  const list = rows(await publicDb().from('public_lottery_active').select('*').limit(5))
  return list.map((r) => ({ id: r.id, status: r.status, started_at: r.started_at, pool_size: r.pool_size, min_per_category: r.min_per_category, competition: r.competition, teams: r.teams ?? [], picks: r.picks ?? [] }))
})
/** The finished result of one draw. Nothing is shown until the Super Admin confirms it. */
export const getLotteryResult = cache(async (id: string): Promise<LotteryPublic | null> => {
  const r = rows(await publicDb().from('public_lottery_results').select('*').eq('id', id).limit(1))[0]
  if (!r) return null
  return { id: r.id, status: r.status, started_at: r.started_at, pool_size: r.pool_size, min_per_category: r.min_per_category, competition: r.competition, teams: r.teams ?? [], picks: r.picks ?? [] }
})
