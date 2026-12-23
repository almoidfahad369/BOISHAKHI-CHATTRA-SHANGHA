import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { publicHost } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'
import { requirePage } from '@/lib/auth'
import { adminDb, db } from '@/lib/supabase/server'
import { SEASON_COOKIE, bplNeed } from './access'
import type { Row } from '@/lib/utils'

const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)
/** Stops on a database error instead of showing an empty list. */
export function rows(result: { data: unknown; error: { message: string; code?: string } | null }): Row[] {
  if (result.error) throw Object.assign(new Error(result.error.message), { code: result.error.code })
  return (result.data ?? []) as Row[]
}

export const getSeasons = cache(async () => rows(await (await db()).from('bpl_seasons').select('*').order('year', { ascending: false }).order('created_at', { ascending: false })))
/** The season in the address, else the one chosen in the header, else the active one, else the newest. */
export const getSeason = cache(async (wanted?: string | null): Promise<Row | null> => {
  const seasons = await getSeasons()
  if (wanted) return seasons.find((s) => s.id === wanted) ?? null
  const chosen = (await cookies()).get(SEASON_COOKIE)?.value
  return seasons.find((s) => s.id === chosen) ?? seasons.find((s) => s.is_active) ?? seasons[0] ?? null
})
export const getSettings = async (season: string) => (await (await db()).from('bpl_settings').select('*').eq('season_id', season).single()).data as Row

export const getTeams = async (season: string, all = false) => { let q = (await db()).from('bpl_teams').select('*').eq('season_id', season); if (!all) q = q.is('deleted_at', null); return rows(await q.order('created_at')) }
export const getPlayers = async (season: string) => rows(await (await db()).from('bpl_players').select('*').eq('season_id', season).order('name_bn').limit(1000))
export const getTournaments = async (season: string) => rows(await (await db()).from('bpl_tournaments').select('*').eq('season_id', season).order('created_at'))
export async function getMatches(season: string, filter: { status?: string[]; tournament?: string; limit?: number; newest?: boolean } = {}) {
  let q = (await db()).from('bpl_match_list').select('*').eq('season_id', season)
  if (filter.status) q = q.in('status', filter.status)
  if (isId(filter.tournament)) q = q.eq('tournament_id', filter.tournament)
  return rows(await q.order('match_datetime', { ascending: !filter.newest, nullsFirst: false }).order('match_no', { ascending: !filter.newest }).limit(filter.limit ?? 500))
}
export const getPoints = async (season: string) => rows(await (await db()).from('bpl_points_list').select('*').eq('season_id', season).order('tournament_id').order('group_name').order('place'))

export const BOARDS = { runs: ['runs', false], wickets: ['wickets', false], strike_rate: ['strike_rate', false], economy: ['economy', true], sixes: ['sixes', false], fours: ['fours', false] } as const
export type Board = keyof typeof BOARDS
/** Rates need a small sample first, otherwise one lucky ball would lead the list. */
export async function getLeaders(season: string, board: Board, { team, role, limit = 20 }: { team?: string; role?: string; limit?: number } = {}) {
  const [column, ascending] = BOARDS[board]; let q = (await db()).from('bpl_leaders').select('*').eq('season_id', season)
  if (isId(team)) q = q.eq('team_id', team)
  if (role && /^[a-z_]+$/.test(role)) q = q.eq('playing_role', role)
  q = board === 'economy' ? q.gte('balls_bowled', 6) : board === 'strike_rate' ? q.gte('balls_faced', 10) : q.gt(column, 0)
  if (board === 'runs') return rows(await q.order(column, { ascending }).order('strike_rate', { ascending: false }).limit(limit))
  if (board === 'wickets') return rows(await q.order(column, { ascending }).order('economy').limit(limit))
  return rows(await q.order(column, { ascending }).order(board === 'economy' ? 'wickets' : 'runs', { ascending: false }).limit(limit))
}
export const getAwards = async (season: string) => rows(await (await db()).from('bpl_awards').select('*').eq('season_id', season))

export async function getMatch(id: string) {
  if (!isId(id)) return null
  const client = await db(); const { data: match } = await client.from('bpl_match_list').select('*').eq('id', id).maybeSingle()
  if (!match) return null
  const teams = [match.team_a_id, match.team_b_id].filter(Boolean)
  const [innings, balls, players] = await Promise.all([
    client.from('bpl_innings').select('*').eq('match_id', id).order('number'), client.from('bpl_balls').select('*').eq('match_id', id).eq('is_undone', false).order('seq').limit(1000),
    teams.length ? client.from('bpl_players').select('*').in('team_id', teams).order('jersey_no').order('name_bn') : Promise.resolve({ data: [], error: null }),
  ])
  return { match: match as Row, innings: rows(innings), balls: rows(balls), players: rows(players) }
}
export type BplMatch = NonNullable<Awaited<ReturnType<typeof getMatch>>>

/** Scorers with their matches. Names come from the staff-readable user list. */
export async function getScorers() {
  const client = await db(); const list = rows(await client.from('bpl_scorers').select('*').eq('is_active', true).order('created_at'))
  const users = list.length ? rows(await client.from('users').select('id, full_name, email, mobile').in('id', [...new Set(list.map((s) => s.user_id as string))])) : []
  return users.map((u) => ({ ...u, primary: (list.find((s) => s.user_id === u.id && s.permission_level === 'primary')?.match_ids ?? []) as string[], read_only: (list.find((s) => s.user_id === u.id && s.permission_level === 'read_only')?.match_ids ?? []) as string[] })) as (Row & { primary: string[]; read_only: string[] })[]
}

/** Application photos sit in the private bucket. Call only after a permission check. */
export async function signPhotos(paths: (string | null)[]) {
  const names = [...new Set(paths.filter((p): p is string => !!p?.startsWith('member-docs/')))]; const out: Record<string, string> = {}
  await Promise.all(names.map(async (p) => { const { data } = await adminDb().storage.from('member-docs').createSignedUrl(p.replace('member-docs/', ''), 600); if (data) out[p] = publicHost(data.signedUrl) }))
  return out
}

export type ApplicationFilter = { status?: string; role?: string; area?: string; q?: string; page?: number; size?: number }
export async function getApplications(season: string, { status, role, area, q, page = 1, size = 25 }: ApplicationFilter = {}) {
  const { data, error } = await (await db()).rpc('bpl_application_list', { p_season: season, p_status: status || null, p_role: role || null, p_area: isId(area) ? area : null, p_search: q || null, p_limit: size, p_offset: (page - 1) * size })
  if (error) throw Object.assign(new Error(error.message), { code: error.code })
  return data as { total: number; rows: Row[] }
}

export type AuditFilter = { action?: string; match?: string; who?: string; from?: string; to?: string; page?: number; size?: number }
export async function getAudit({ action, match, who, from, to, page = 1, size = 40 }: AuditFilter = {}) {
  const client = await db(); let q = client.from('bpl_score_audit').select('*', { count: 'exact' })
  if (action && /^[a-z_]+$/.test(action)) q = q.eq('action', action)
  if (isId(match)) q = q.eq('match_id', match)
  if (isId(who)) q = q.eq('changed_by', who)
  if (/^\d{4}-\d\d-\d\d$/.test(from ?? '')) q = q.gte('created_at', `${from}T00:00:00+06:00`)
  if (/^\d{4}-\d\d-\d\d$/.test(to ?? '')) q = q.lte('created_at', `${to}T23:59:59+06:00`)
  const result = await q.order('id', { ascending: false }).range((page - 1) * size, page * size - 1); const list = rows(result)
  const [users, matches] = await Promise.all([
    client.from('users').select('id, full_name').in('id', [...new Set(list.map((x) => x.changed_by).filter(Boolean))]), client.from('bpl_match_list').select('*').in('id', [...new Set(list.map((x) => x.match_id).filter(Boolean))]),
  ])
  return { total: result.count ?? 0, rows: list.map((x) => ({ ...x, by: users.data?.find((u) => u.id === x.changed_by)?.full_name ?? null, match: matches.data?.find((m) => m.id === x.match_id) ?? null })) as Row[] }
}

/** Matches a scorer may open; BPL Admins see every match of the season. */
export async function getScoringMatches(userId: string, manager: boolean, season: string | null) {
  if (manager) return season ? (await getMatches(season)).map((m) => ({ ...m, permission_level: 'primary' }) as Row) : []
  return rows(await (await db()).from('bpl_scorer_matches').select('*').eq('scorer_user_id', userId).order('match_datetime'))
}

/** Every BPL page starts here: role check from the shared table, language, database client and season. */
export async function openBpl(path: string) {
  const access = await requirePage(...bplNeed(path)!); const [i18n, client, season] = await Promise.all([getI18n(), db(), getSeason()])
  return { access, ...i18n, client, season, editable: !!season && !season.archived_at }
}
