import 'server-only'
import { mediaUrl } from './env'
import { db } from './supabase/server'
import type { Row } from './utils'

export async function loadAuction(id: string) {
  const client = await db()
  const [t, s, teams, players, bids] = await Promise.all([
    client.from('tournament_list').select('*').eq('id', id).maybeSingle(), client.from('auction_state').select('*').eq('tournament_id', id).maybeSingle(),
    client.from('team_summary').select('*').eq('tournament_id', id).order('created_at'), client.from('tournament_players').select('*').eq('tournament_id', id).neq('status', 'withdrawn').order('category').order('base_price', { ascending: false }).order('created_at'),
    client.from('auction_bids').select('*').eq('tournament_id', id).order('id', { ascending: false }).limit(60),
  ])
  if (!t.data) return null
  const withMedia = (rows: Row[] | null, key: string) => (rows ?? []).map((r) => ({ ...r, media: mediaUrl(r[key]) }) as Row)
  return { tournament: t.data as Row, state: s.data as Row | null, teams: withMedia(teams.data, 'logo_url'), players: withMedia(players.data, 'photo_url'), bids: (bids.data ?? []) as Row[], serverNow: new Date().getTime() }
}
export type AuctionData = NonNullable<Awaited<ReturnType<typeof loadAuction>>>
