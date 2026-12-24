import 'server-only'
import { db } from './supabase/server'
import type { Row } from './utils'

export async function loadMatch(id: string) {
  const client = await db()
  const { data: match } = await client.from('match_list').select('*').eq('id', id).maybeSingle()
  if (!match) return null
  const teams = [match.team_a_id, match.team_b_id].filter(Boolean)
  const [innings, batting, bowling, balls, events, players] = await Promise.all([
    client.from('innings').select('*').eq('match_id', id).order('number'), client.from('batting_card').select('*').eq('match_id', id).order('position'),
    client.from('bowling_card').select('*').eq('match_id', id).order('position'), client.from('deliveries').select('*').eq('match_id', id).order('id').limit(1000),
    client.from('match_events_active').select('*').eq('match_id', id).order('minute'), teams.length ? client.from('tournament_players').select('*').in('team_id', teams).order('jersey_no').order('created_at') : Promise.resolve({ data: [] as Row[] }),
  ])
  return { match: match as Row, innings: (innings.data ?? []) as Row[], batting: (batting.data ?? []) as Row[], bowling: (bowling.data ?? []) as Row[], balls: (balls.data ?? []) as Row[], events: (events.data ?? []) as Row[], players: (players.data ?? []) as Row[] }
}
export type MatchData = NonNullable<Awaited<ReturnType<typeof loadMatch>>>
