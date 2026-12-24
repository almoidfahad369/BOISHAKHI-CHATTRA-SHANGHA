import { can, getAccess, type Permission } from '@/lib/auth'
import { csvCell } from '@/lib/files-server'
import { todayInDhaka } from '@/lib/i18n'
import { adminDb, db } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'

const LISTS: Record<string, { need: Permission[]; from: string; order: string; columns: string[] }> = {
  members: { need: ['members.view'], from: 'members', order: 'created_at', columns: ['membership_id', 'application_no', 'full_name_bn', 'full_name_en', 'father_name', 'mother_name', 'mobile', 'email', 'dob', 'blood_group', 'profession', 'membership_type', 'full_address', 'verification_status', 'joined_date', 'is_active'] },
  finance: { need: ['finance.manage', 'reports.view'], from: 'finance_ledger', order: 'occurred_on', columns: ['occurred_on', 'receipt_no', 'kind', 'category', 'amount', 'party_bn', 'membership_id', 'method', 'reference', 'description', 'voided_at', 'void_reason'] },
}
const TABLES = ['areas', 'users', 'roles', 'role_permissions', 'user_roles', 'members', 'member_change_requests', 'counters', 'club_profile', 'timeline_entries', 'news', 'notices', 'gallery_items', 'committees', 'committee_positions', 'committee_terms', 'committee_assignments', 'events', 'event_rsvps', 'attendance_records', 'feedback', 'sponsors', 'fee_plans', 'member_fees', 'finance_transactions', 'sports', 'venues', 'tournaments', 'teams', 'tournament_players', 'auction_state', 'auction_bids', 'matches', 'innings', 'deliveries', 'match_events', 'match_scorers', 'score_audit', 'team_roles', 'team_change_requests', 'lottery_sessions', 'lottery_assignments', 'lottery_audit', 'tournament_results',
  'bpl_seasons', 'bpl_settings', 'bpl_teams', 'bpl_applications', 'bpl_players', 'bpl_tournaments', 'bpl_scorers', 'bpl_matches', 'bpl_innings', 'bpl_balls', 'bpl_points_table', 'bpl_player_stats', 'bpl_awards', 'bpl_score_audit', 'audit_logs']
const KEY: Record<string, string[]> = { role_permissions: ['role_id', 'permission'], user_roles: ['user_id', 'role_id'], counters: ['scope', 'year'], event_rsvps: ['event_id', 'member_id'], attendance_records: ['event_id', 'member_id'], sports: ['key'], auction_state: ['tournament_id'] }

type Client = ReturnType<typeof adminDb>
/** Reads every row in fixed-size pages, in primary-key order so that no row is skipped or repeated. */
async function all(client: Client, from: string, order: string[]) {
  const rows: Row[] = []
  for (let at = 0; ; at += 1000) {
    let query = client.from(from).select('*')
    for (const column of order) query = query.order(column)
    const { data, error } = await query.range(at, at + 999)
    if (error) throw new Error(`${from}: ${error.message}`)
    rows.push(...(data as Row[]))
    if (data.length < 1000) return rows
  }
}

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const [{ name }, access] = await Promise.all([params, getAccess()]); const day = todayInDhaka()
  const file = (body: string, type: string, filename: string) => new Response(body, { headers: { 'Content-Type': `${type}; charset=utf-8`, 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'no-store' } })
  if (name === 'backup') {
    if (!can(access, 'backup.export')) return new Response('Forbidden', { status: 403 })
    const client = adminDb(); const tables: Record<string, Row[]> = {}
    for (const table of TABLES) tables[table] = await all(client, table, KEY[table] ?? ['id'])
    return file(JSON.stringify({ club: 'BCS', created_at: new Date().toISOString(), tables }), 'application/json', `bcs-backup-${day}.json`)
  }
  const list = Object.hasOwn(LISTS, name) ? LISTS[name] : null
  if (!list) return new Response('Not found', { status: 404 })
  if (!can(access, ...list.need)) return new Response('Forbidden', { status: 403 })
  const rows = await all((await db()) as unknown as Client, list.from, [list.order, 'id'])
  return file(`\uFEFF${[list.columns.join(','), ...rows.map((r) => list.columns.map((c) => csvCell(r[c])).join(','))].join('\r\n')}`, 'text/csv', `bcs-${name}-${day}.csv`)
}
