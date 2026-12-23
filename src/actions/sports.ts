'use server'
import { after } from 'next/server'
import { callRpc, fail, failCode, guard } from '@/lib/action'
import { knockout, roundRobin, schedule } from '@/lib/fixtures'
import { fromLocalInput } from '@/lib/i18n'
import { getI18n } from '@/lib/i18n-server'
import { dispatchOutbox } from '@/lib/notify'
import { db } from '@/lib/supabase/server'
import type { ActionResult, Row } from '@/lib/utils'

// ---------- fixtures ----------
export async function generateFixtures(tournament: string, o: { mode: 'league' | 'double' | 'knockout'; date: string; time: string; perDay: number; gap: number; shuffle: boolean }): Promise<ActionResult<number>> {
  const { t } = await getI18n()
  if (!(await guard('tournaments.manage', 'sports.manage'))) return failCode('FORBIDDEN')
  const client = await db()
  const [{ data: teams }, { count }, { data: row }] = await Promise.all([
    client.from('teams').select('id, seed').eq('tournament_id', tournament).order('seed', { ascending: true, nullsFirst: false }).order('created_at'),
    client.from('matches').select('id', { count: 'exact', head: true }).eq('tournament_id', tournament),
    client.from('tournaments').select('venue_id').eq('id', tournament).single(),
  ])
  if (count) return { ok: false, error: t('সূচি আগেই তৈরি হয়েছে। নতুন সূচির আগে পুরোনো ম্যাচগুলো মুছুন।', 'Fixtures already exist. Delete the old matches first.') }
  if (!teams || teams.length < 2) return { ok: false, error: t('কমপক্ষে ২টি দল যোগ করুন।', 'Add at least 2 teams.') }
  if (!o.date || !o.time) return { ok: false, error: t('শুরুর তারিখ ও সময় দিন।', 'Choose a start date and time.') }
  const ids = teams.map((x) => x.id as string)
  if (o.shuffle) for (let i = ids.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [ids[i], ids[j]] = [ids[j], ids[i]] }
  const matches = o.mode === 'knockout' ? knockout(ids) : roundRobin(ids, o.mode === 'double' ? 2 : 1)
  const rows = schedule(matches, o.date, o.time, Math.max(1, o.perDay), Math.max(10, o.gap), o.mode === 'knockout').map((m) => ({ ...m, tournament_id: tournament, venue_id: row?.venue_id ?? null }))
  const { error } = await client.from('matches').insert(rows)
  return error ? fail(error) : { ok: true, data: rows.length }
}

export async function saveMatch(tournament: string, id: string | null, v: Row): Promise<ActionResult> {
  if (!(await guard('tournaments.manage', 'sports.manage'))) return failCode('FORBIDDEN')
  const { t } = await getI18n()
  if (v.team_a_id && v.team_a_id === v.team_b_id) return { ok: false, error: t('দুটি আলাদা দল বাছাই করুন।', 'Choose two different teams.') }
  const values = { team_a_id: v.team_a_id || null, team_b_id: v.team_b_id || null, stage: v.stage || 'group', match_no: Number(v.match_no) || 1, scheduled_at: fromLocalInput(v.scheduled_at ?? ''), venue_id: v.venue_id || null, overs: v.overs ? Number(v.overs) : null, officials: v.officials ?? '' }
  const table = (await db()).from('matches')
  const { data, error } = id ? await table.update(values).eq('id', id).eq('status', 'scheduled').select('id') : await table.insert({ ...values, tournament_id: tournament }).select('id')
  return error ? fail(error) : data?.length ? { ok: true } : failCode('INVALID_STATUS')
}

export async function deleteMatch(id: string): Promise<ActionResult> {
  if (!(await guard('tournaments.manage', 'sports.manage'))) return failCode('FORBIDDEN')
  const { data, error } = await (await db()).from('matches').delete().eq('id', id).eq('status', 'scheduled').select('id')
  return error ? fail(error) : data?.length ? { ok: true } : failCode('INVALID_STATUS')
}

export async function acceptPlayer(id: string, category: string, basePrice: number): Promise<ActionResult> {
  if (!(await guard('tournaments.manage', 'sports.manage'))) return failCode('FORBIDDEN')
  const { data, error } = await (await db()).from('tournament_players').update({ status: 'available', category, base_price: Math.max(0, Math.round(basePrice)) }).eq('id', id).eq('status', 'registered').select('id')
  return error ? fail(error) : data?.length ? { ok: true } : failCode('INVALID_STATUS')
}

export async function setBestPlayer(tournament: string, player: string): Promise<ActionResult> {
  if (!(await guard('tournaments.manage', 'sports.manage'))) return failCode('FORBIDDEN')
  const { error } = await (await db()).from('tournaments').update({ best_player_id: player || null }).eq('id', tournament)
  return error ? fail(error) : { ok: true }
}

/** Leagues without a final: the committee confirms the champion from the points table. */
export async function setChampions(tournament: string, champion: string, runnerUp: string): Promise<ActionResult> {
  if (!(await guard('tournaments.manage', 'sports.manage'))) return failCode('FORBIDDEN')
  const { t } = await getI18n()
  if (!champion || champion === runnerUp) return { ok: false, error: t('চ্যাম্পিয়ন ও রানার্সআপ আলাদা দল হতে হবে।', 'Champion and runner-up must be different teams.') }
  const { error } = await (await db()).from('tournaments').update({ champion_team_id: champion, runner_up_team_id: runnerUp || null, status: 'completed' }).eq('id', tournament)
  return error ? fail(error) : { ok: true }
}

// ---------- auction ----------
export async function openPlayer(tournament: string, player: string) { const r = await callRpc('auction_open_player', { p_tournament: tournament, p_player: player }); after(() => dispatchOutbox()); return r }
export const placeBid = async (tournament: string, team: string, amount: number) => callRpc<number>('place_bid', { p_tournament: tournament, p_team: team, p_amount: amount })
export async function closePlayer(tournament: string, sold: boolean) { const r = await callRpc('auction_close_player', { p_tournament: tournament, p_sold: sold }); after(() => dispatchOutbox()); return r }
export const auctionControl = async (tournament: string, action: string) => callRpc('auction_control', { p_tournament: tournament, p_action: action })

// ---------- scoring ----------
export const startMatch = async (match: string, tossWinner: string | null, decision: string | null) => callRpc('start_match', { p_match: match, p_toss_winner: tossWinner || null, p_decision: decision || null })
export const startInnings = async (match: string, v: { batting: string; striker: string; nonStriker: string; bowler: string }) =>
  callRpc('start_innings', { p_match: match, p_batting: v.batting, p_striker: v.striker, p_non_striker: v.nonStriker, p_bowler: v.bowler })
export type Ball = { runs: number; extra?: string | null; extraRuns?: number; wicket?: string | null; dismissed?: string | null; fielder?: string | null; next?: string | null }
export const recordBall = async (innings: string, b: Ball) =>
  callRpc('record_ball', { p_innings: innings, p_runs: b.runs, p_extra: b.extra || null, p_extra_runs: b.extraRuns ?? 0, p_wicket: b.wicket || null, p_dismissed: b.dismissed || null, p_fielder: b.fielder || null, p_next_batter: b.next || null })
export const undoBall = async (match: string) => callRpc('undo_ball', { p_match: match })
export const setCrease = async (innings: string, striker: string, nonStriker: string, bowler: string) => callRpc('set_crease', { p_innings: innings, p_striker: striker || null, p_non_striker: nonStriker || null, p_bowler: bowler || null })
export const closeInnings = async (innings: string) => callRpc('close_innings', { p_innings: innings })
export const setManOfMatch = async (match: string, player: string) => callRpc('set_man_of_match', { p_match: match, p_player: player })
export const setResult = async (match: string, v: { status: string; winner?: string | null; type?: string; scoreA?: number; scoreB?: number; sets?: { a: number; b: number }[]; mom?: string | null }) =>
  callRpc('set_match_result', { p_match: match, p_status: v.status, p_winner: v.winner || null, p_type: v.type ?? 'score', p_score_a: v.scoreA ?? 0, p_score_b: v.scoreB ?? 0, p_sets: v.sets ?? [], p_mom: v.mom || null })

export async function addMatchEvent(match: string, v: { tournament: string; team: string; player: string; kind: string; minute: number }): Promise<ActionResult> {
  const { error } = await (await db()).from('match_events').insert({ match_id: match, tournament_id: v.tournament, team_id: v.team, player_id: v.player || null, kind: v.kind, minute: Math.min(130, Math.max(0, Math.round(v.minute))) })
  return error ? fail(error) : { ok: true }
}
export async function removeMatchEvent(id: number): Promise<ActionResult> {
  const { data, error } = await (await db()).from('match_events').delete().eq('id', id).select('id')
  return error ? fail(error) : data?.length ? { ok: true } : failCode('FORBIDDEN')
}
