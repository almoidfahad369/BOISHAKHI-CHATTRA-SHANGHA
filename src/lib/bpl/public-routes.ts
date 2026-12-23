import 'server-only'
import type { Row } from '@/lib/utils'
import { board } from './admin-routes'
import { ApiError, createApi, text, type Handler } from './api'
import { getLeaders, getMatch, getMatches, getPoints } from './data'
import { scorecard } from './scorecard'

const pick = (row: Row, keys: string[]) => Object.fromEntries(keys.map((k) => [k, row[k]]))
const MATCH = ['id', 'match_no', 'stage', 'group_name', 'tournament_id', 'tournament_name', 'tournament_name_en', 'match_datetime', 'venue', 'umpire_name', 'status', 'team_a_id', 'a_name', 'a_name_en', 'a_short', 'a_color', 'a_logo', 'team_b_id', 'b_name', 'b_name_en', 'b_short', 'b_color', 'b_logo', 'slot_a', 'slot_b', 'toss_info_json', 'result_json', 'innings', 'mom_bn', 'mom_en']

/** Read-only. Only fields meant for spectators leave this API: no member, scorer or application data. */
const routes: Record<string, Handler> = {
  'GET live/:id': async (c) => {
    const d = await getMatch(c.id); if (!d) throw new ApiError('NOT_FOUND')
    return {
      match: pick(d.match, MATCH), players: d.players.map((p) => pick(p, ['id', 'team_id', 'name_bn', 'name_en', 'playing_role', 'jersey_no', 'is_captain', 'is_wicketkeeper'])),
      innings: d.innings.map((i) => { const balls = d.balls.filter((b) => b.innings_id === i.id); return { ...pick(i, ['id', 'number', 'batting_team_id', 'bowling_team_id', 'total_runs', 'wickets', 'overs', 'legal_balls', 'extras_json', 'overs_limit', 'target', 'is_revised', 'is_closed', 'striker_id', 'non_striker_id', 'bowler_id']), ...scorecard(i, balls), recent: balls.slice(-12).map((b) => pick(b, ['over_no', 'ball_no', 'runs', 'extra_type', 'extra_runs', 'wicket_type'])) } }),
    }
  },
  'GET points-table': async (c) => (await getPoints((await c.season()).id)).map((p) => pick(p, ['tournament_id', 'tournament_name', 'tournament_name_en', 'group_name', 'place', 'team_id', 'name', 'name_en', 'short_name', 'color', 'logo_url', 'played', 'won', 'lost', 'tie', 'points', 'nrr'])),
  'GET fixtures': async (c) => (await getMatches((await c.season()).id, { status: text(c.query, 'status')?.split(','), tournament: text(c.query, 'tournament') })).map((m) => pick(m, MATCH)),
  'GET stats/leaders': async (c) => (await getLeaders((await c.season()).id, board(c.query), { team: text(c.query, 'team'), role: text(c.query, 'role') })).map((p) => pick(p, ['player_id', 'name_bn', 'name_en', 'playing_role', 'team_id', 'team_name', 'team_name_en', 'matches', 'innings', 'runs', 'highest', 'average', 'strike_rate', 'balls_faced', 'fours', 'sixes', 'wickets', 'overs_bowled', 'runs_conceded', 'economy', 'catches', 'stumpings', 'mom_awards'])),
}
export const publicApi = createApi('/api/bpl/public', routes, 'public, max-age=0, s-maxage=5, stale-while-revalidate=15')
