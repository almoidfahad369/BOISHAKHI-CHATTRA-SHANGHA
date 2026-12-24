import 'server-only'
import { can, type Access } from '@/lib/auth'
import { rows } from '@/lib/bpl/data'
import { db } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'
import { getLive } from './data'

/** Tournament matches this person may score: all of them for scoring staff, otherwise only the assigned ones. */
export async function getOwnMatches(access: Access): Promise<Row[]> {
  const client = await db(); const list = client.from('match_list').select('*').in('status', ['scheduled', 'live']).order('scheduled_at').limit(200)
  if (can(access, 'scoring.manage')) return rows(await list).map((m) => ({ ...m, permission_level: 'primary' }))
  const own = rows(await client.from('match_scorers').select('match_id, level').eq('user_id', access.id)); if (!own.length) return []
  return rows(await client.from('match_list').select('*').in('id', own.map((x) => x.match_id)).order('scheduled_at')).map((m) => ({ ...m, permission_level: own.find((x) => x.match_id === m.id)?.level }))
}

/** The scorer sees the same match as the public, plus the level of access and the lock. */
export async function getScorerView(id: string) {
  const client = await db(); const { data: level } = await client.rpc('match_level', { p_match: id }); if (!level) return null
  const m = rows(await client.from('match_list').select('*').eq('id', id).limit(1))[0]; const view = m && (await getLive(m.public_slug))
  return view ? { level: level as 'manage' | 'primary' | 'read_only', locked: m.is_locked as boolean, view } : null
}
