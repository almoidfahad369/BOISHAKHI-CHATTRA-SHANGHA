import 'server-only'
import { headers } from 'next/headers'
import { can, getAccess, type Permission } from './auth'
import { friendlyError } from './errors'
import { getI18n } from './i18n-server'
import { adminDb, db } from './supabase/server'
import type { ActionResult } from './utils'

export const fail = async (error: { message?: string; code?: string } | null): Promise<{ ok: false; error: string }> => ({ ok: false, error: friendlyError(error, (await getI18n()).t) })
export const failCode = (code: string) => fail({ message: code })

export async function guard(...any: Permission[]) {
  const access = await getAccess()
  return can(access, ...any) ? access : null
}

/** Calls a database function as the signed-in user. The function re-checks permission itself. */
export async function callRpc<D = undefined>(name: string, args: Record<string, unknown>): Promise<ActionResult<D>> {
  const { data, error } = await (await db()).rpc(name, args)
  return error ? fail(error) : { ok: true, data: (data ?? undefined) as D }
}

export async function withinLimit(scope: string, max: number, seconds: number) {
  const h = await headers()
  const ip = h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown'
  const { data } = await adminDb().rpc('hit_rate_limit', { p_key: `${scope}:${ip}`, p_max: max, p_seconds: seconds })
  return data !== false
}
