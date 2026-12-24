import 'server-only'
import { rows } from '@/lib/bpl/data'
import type { Format, T } from '@/lib/i18n'
import { db } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'

/** What a proposal asks for, in words. */
export function changeText(r: Row, players: Row[], f: Format, t: T): string[] {
  const c = r.changes as Row
  return [c.captain_player_id && `${t('অধিনায়ক', 'Captain')}: ${f.pick(players.find((p) => p.id === c.captain_player_id)) || '—'}`, c.short_name && `${t('সংক্ষিপ্ত নাম', 'Short name')}: ${c.short_name}`, c.color && `${t('রঙ', 'Colour')}: ${c.color}`].filter(Boolean) as string[]
}
/** The players named in these proposals, from both kinds of competition. */
export async function namedPlayers(requests: Row[]) {
  const ids = [...new Set(requests.map((r) => r.changes?.captain_player_id).filter(Boolean))]; if (!ids.length) return []
  const client = await db(); return (await Promise.all([client.from('bpl_players').select('id, name_bn, name_en').in('id', ids).then(rows), client.from('tournament_players').select('id, name_bn, name_en').in('id', ids).then(rows)])).flat()
}
