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
export const getCompetitions = cache(async (kind?: Kind) => { let q = publicDb().from('competitions').select('*').neq('status', 'draft'); if (kind) q = q.eq('type', kind); return rows(await q.order('year', { ascending: false }).limit(100)) })
export const getCompetition = cache(async (kind: string, id: string) => rows(await publicDb().from('competitions').select('*').eq('type', kind).eq('id', id).neq('status', 'draft').limit(1))[0] ?? null)

export async function getFixtures(kind: Kind, id: string): Promise<LiveSummary[]> {
  const client = publicDb()
  return kind === 'bpl' ? rows(await client.from('bpl_match_list').select('*').eq('season_id', id).order('match_datetime', { nullsFirst: false }).order('match_no').limit(500)).map(bplSummary)
    : rows(await client.from('match_list').select('*').eq('tournament_id', id).order('scheduled_at', { nullsFirst: false }).order('match_no').limit(500)).map(matchSummary)
}

export type Standing = { team: string; bn: string; en: string; short: string; color: string; logo: string | null; group: string; place: number; played: number; won: number; lost: number; drawn: number; points: number; nrr: number | null; forGoals: number; against: number }
export async function getStandings(kind: Kind, id: string): Promise<Standing[]> {
  const client = publicDb()
  if (kind === 'bpl') return rows(await client.from('bpl_points_list').select('*').eq('season_id', id).order('tournament_id').order('group_name').order('place')).map((p) => ({ team: p.team_id, bn: p.name, en: p.name_en || p.name, short: p.short_name, color: p.color, logo: p.logo_url, group: `${p.tournament_name}${p.group_name && p.group_name !== 'A' ? ` ${p.group_name}` : ''}`, place: p.place, played: p.played, won: p.won, lost: p.lost, drawn: p.tie, points: p.points, nrr: Number(p.nrr), forGoals: 0, against: 0 }))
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
  await Promise.all(BOARDS[kind].map(async (board) => {
    const list = rows(await (kind === 'bpl' ? client.from('bpl_leaders').select('*').eq('season_id', id) : client.from('player_stats').select('*').eq('tournament_id', id)).gt(board, 0).order(board, { ascending: false }).limit(limit))
    out[board] = list.map((p) => ({ id: p.player_id, bn: p.name_bn, en: p.name_en || p.name_bn, teamBn: p.team_name ?? p.team_bn ?? '', teamEn: p.team_name_en || p.team_en || p.team_name || p.team_bn || '', color: p.color ?? '#0B6E2E', value: p[board], note: { strike_rate: p.strike_rate === null || p.strike_rate === undefined ? null : Number(p.strike_rate), economy: p.economy === null || p.economy === undefined ? null : Number(p.economy), average: p.average === null || p.average === undefined ? null : Number(p.average) } }))
  }))
  return out
}

export type Squad = { id: string; bn: string; en: string; short: string; color: string; logo: string | null; admin: { bn: string; en: string; plays: string | null } | null; players: { id: string; bn: string; en: string; role: string; jersey: number | null; captain: boolean; keeper: boolean; admin: boolean }[] }
export async function getSquads(kind: Kind, id: string): Promise<Squad[]> {
  const client = publicDb(); const bpl = kind === 'bpl'
  const teams = rows(bpl ? await client.from('bpl_teams').select('*').eq('season_id', id).is('deleted_at', null).order('created_at') : await client.from('teams').select('*').eq('tournament_id', id).order('created_at'))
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
