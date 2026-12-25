import 'server-only'
import { NextResponse } from 'next/server'
import type { z } from 'zod'
import { can, getAccess, type Access } from '@/lib/auth'
import { friendlyError } from '@/lib/errors'
import type { Format, T } from '@/lib/i18n'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'
import { bplNeed } from './access'
import { getSeason, rows } from './data'

export class ApiError extends Error { constructor(public code: string) { super(code) } }

const STATUS: Record<string, number> = { SIGNED_OUT: 401, FORBIDDEN: 403, '42501': 403, NOT_FOUND: 404, METHOD: 405, MATCH_LOCKED: 423, RATE_LIMITED: 429 }
const CONFLICT = new Set(['23505', 'EMAIL_EXISTS', '23503', 'ALREADY_APPLIED', 'INVALID_STATUS', 'FIXTURES_EXIST', 'HAS_HISTORY', 'SEASON_ARCHIVED', 'MATCH_STARTED', 'MATCH_IS_LIVE', 'MATCH_NOT_LIVE', 'INNINGS_CLOSED', 'NEXT_MATCH_STARTED', 'PLAYER_HAS_PLAYED', 'VENUE_CONFLICT', 'TEAM_CONFLICT', 'UMPIRE_CONFLICT', 'REGISTRATION_CLOSED', 'PERIOD_OPEN', 'PERIOD_NOT_STARTED', 'RESULT_READY', 'MATCH_NOT_FINISHED', 'INNINGS_COMPLETE', 'UNDO_WINDOW', 'NOTHING_TO_UNDO', 'LOTTERY_OPEN', 'LOTTERY_CHANGED', 'DEADLINE_OPEN', 'REQUEST_PENDING', 'ADMIN_OTHER_TEAM', 'SQUAD_FULL', 'ALREADY_DRAWN', 'REASON_REQUIRED', 'TEAM_HAS_MATCHES'])

type Client = Awaited<ReturnType<typeof db>>
export type Ctx = { request: Request; access: Access | null; id: string; query: URLSearchParams; client: Client; t: T; f: Format; body: <S extends z.ZodType>(schema: S) => Promise<z.infer<S>>; season: () => Promise<Row>; rpc: <D = undefined>(name: string, args: Row) => Promise<D> }
export type Handler = (c: Ctx) => Promise<unknown>

type DbResult = { data: unknown; error: { message: string; code?: string; details?: string } | null }
const raise = (e: NonNullable<DbResult['error']>) => { throw Object.assign(new Error(e.message), { code: e.code, details: e.details }) }
/** First changed row. Row level security hides rows the caller may not change, which reads as "not found". */
export function one(result: DbResult): Row {
  if (result.error) raise(result.error)
  const row = rows({ data: result.data, error: null })[0]
  if (!row) throw new ApiError('NOT_FOUND')
  return row
}
export const page = (q: URLSearchParams) => Math.max(1, Number(q.get('page')) || 1)
export const text = (q: URLSearchParams, key: string) => q.get(key) || undefined

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export function createApi(base: string, routes: Record<string, Handler>, cache = 'no-store') {
  const table = Object.entries(routes).map(([key, handler]) => { const [method, path] = key.split(' '); return { method, parts: path.split('/'), handler } })

  return async function handle(request: Request, { params }: { params: Promise<{ path: string[] }> }): Promise<Response> {
    const [{ path }, { t, f }] = await Promise.all([params, getI18n()])
    const reply = (error: { message?: string; code?: string; details?: string }) => {
      const code = error.message && /^[A-Z_]+$/.test(error.message) ? error.message : error.code ?? 'ERROR'
      const known = friendlyError(error, t); const message = code.endsWith('_CONFLICT') && error.details ? `${known} (${t(`ম্যাচ ${f.num(error.details)}`, `match ${error.details}`)})${t('।', '.')}` : known
      return NextResponse.json({ ok: false, code, error: message }, { status: STATUS[code] ?? (CONFLICT.has(code) ? 409 : /^[A-Z][A-Z_]+$/.test(code) && code !== 'ERROR' ? 422 : 500), headers: { 'Cache-Control': 'no-store' } })
    }
    try {
      const need = bplNeed(`${base}/${path.join('/')}`); const access = need ? await getAccess() : null
      if (need && !access) throw new ApiError('SIGNED_OUT')
      if (need && !can(access, ...need)) throw new ApiError('FORBIDDEN')
      if (request.method !== 'GET' && request.headers.get('sec-fetch-site') === 'cross-site') throw new ApiError('FORBIDDEN')

      const fits = table.filter((r) => r.parts.length === path.length && r.parts.every((p, i) => (p === ':id' ? UUID.test(path[i]) : p === '*' || p === path[i])))
      const route = fits.find((r) => r.method === request.method)
      if (!route) return NextResponse.json({ ok: false, code: fits.length ? 'METHOD' : 'NOT_FOUND', error: t('ঠিকানাটি সঠিক নয়।', 'That address does not exist.') }, { status: fits.length ? 405 : 404 })
      const client = await db(); const query = new URL(request.url).searchParams
      const value = await route.handler({
        request, access, client, query, t, f, id: path[route.parts.findIndex((p) => p === ':id' || p === '*')] ?? '',
        body: async (schema) => { const parsed = schema.safeParse(await request.json().catch(() => null)); if (!parsed.success) throw new ApiError('INVALID_INPUT'); return parsed.data as never },
        season: async () => { const s = await getSeason(query.get('season')); if (!s) throw new ApiError('NO_SEASON'); return s },
        rpc: async (name, args) => { const { data, error } = await client.rpc(name, args); if (error) raise(error); return data as never },
      })
      return value instanceof Response ? value : NextResponse.json({ ok: true, data: value ?? null }, { headers: { 'Cache-Control': cache } })
    } catch (error) { return reply(error as Error & { code?: string; details?: string }) }
  }
}
