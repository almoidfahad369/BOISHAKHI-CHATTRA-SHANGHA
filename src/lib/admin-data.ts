import 'server-only'
import type { Format, T } from './i18n'
import { mediaUrl } from './env'
import { RESOURCES, type Relation, type Resource } from './resources'
import { db } from './supabase/server'
import type { Row } from './utils'

export type Choice = { value: string; label: string; note?: string }
export type Choices = Partial<Record<Relation, Choice[]>>
export const PAGE = 25

/** Choices for the pickers of one screen. Scoped lists (teams, players) only show rows of their tournament. */
export async function loadChoices(names: (Relation | undefined)[], f: Format, t: T, tournament?: string): Promise<Choices> {
  const client = await db(); const out: Choices = {}
  await Promise.all([...new Set(names)].map(async (name) => {
    if (!name) return
    const map = (rows: Row[] | null, make: (r: Row) => Choice) => { out[name] = (rows ?? []).map(make) }
    if (name === 'members') map((await client.rpc('member_picker')).data, (r) => ({ value: r.id, label: f.pick(r), note: r.membership_id }))
    else if (name === 'users') map((await client.from('users').select('id, full_name, email, mobile').eq('is_active', true).order('full_name')).data, (r) => ({ value: r.id, label: r.full_name || r.email || r.mobile, note: r.mobile ?? r.email }))
    else if (name === 'sports') map((await client.from('sports').select('*').eq('is_active', true).order('sort_order')).data, (r) => ({ value: r.key, label: f.pick(r) }))
    else if (name === 'positions') {
      const [{ data: rows }, { data: committees }] = await Promise.all([client.from('committee_positions').select('*').order('committee_id').order('rank'), client.from('committees').select('*')])
      map(rows, (r) => ({ value: r.id, label: `${f.pick(r, 'title')} (${f.pick(committees?.find((c) => c.id === r.committee_id))})` }))
    } else if (name === 'committees') map((await client.from('committees').select('*').order('sort_order')).data, (r) => ({ value: r.id, label: f.pick(r) }))
    else if (name === 'terms') map((await client.from('committee_terms').select('*').order('start_date', { ascending: false })).data, (r) => ({ value: r.id, label: f.pick(r) }))
    else if (name === 'areas') map((await client.from('areas').select('*').order('sort_order')).data, (r) => ({ value: r.id, label: f.pick(r), note: r.is_active ? undefined : t('নিষ্ক্রিয়', 'Inactive') }))
    else if (name === 'venues') map((await client.from('venues').select('*').eq('is_active', true).order('name_bn')).data, (r) => ({ value: r.id, label: f.pick(r) }))
    else if (name === 'teams') map((await client.from('teams').select('*').eq('tournament_id', tournament ?? '').order('created_at')).data, (r) => ({ value: r.id, label: f.pick(r) }))
    else if (name === 'players') {
      const [{ data: rows }, { data: teams }] = await Promise.all([client.from('tournament_players').select('*').eq('tournament_id', tournament ?? '').order('name_bn'), client.from('teams').select('id, name_bn, name_en').eq('tournament_id', tournament ?? '')])
      map(rows, (r) => ({ value: r.id, label: f.pick(r), note: f.pick(teams?.find((x) => x.id === r.team_id)) || undefined }))
    }
  }))
  return out
}

export async function loadRecords(key: string, { page = 1, q = '', fixed, size = PAGE }: { page?: number; q?: string; fixed?: Row; size?: number } = {}) {
  const r: Resource = RESOURCES[key]
  let query = (await db()).from(r.view ?? r.table).select('*', { count: 'exact' })
  for (const [k, v] of Object.entries(fixed ?? {})) query = query.eq(k, v)
  const term = q.replace(/[%,()*\\"]/g, ' ').trim()
  if (term && r.search) query = query.or(r.search.map((c) => `${c}.ilike.%${term}%`).join(','))
  for (const o of r.order) query = query.order(o.column, { ascending: o.ascending })
  const { data, count, error } = await query.range((page - 1) * size, page * size - 1)
  if (error) throw new Error(error.message)
  const images = r.columns.filter((c) => c.kind === 'image').map((c) => c.name)
  return { rows: ((data ?? []) as Row[]).map((x) => ({ ...x, _media: Object.fromEntries(images.map((k) => [k, x.kind === 'video' ? null : mediaUrl(x[k])])) }) as Row), total: count ?? 0 }
}
