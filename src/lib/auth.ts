import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { db } from './supabase/server'
import type { Row } from './utils'

export type Permission =
  | 'members.view' | 'members.review' | 'members.approve' | 'areas.manage' | 'roles.manage' | 'audit.view' | 'backup.export'
  | 'committee.manage' | 'club.manage' | 'notices.manage' | 'events.manage' | 'attendance.manage' | 'feedback.manage' | 'content.manage'
  | 'sports.manage' | 'tournaments.manage' | 'auction.manage' | 'scoring.manage' | 'finance.manage' | 'reports.view' | 'notifications.view'
  | 'bpl.manage' | 'bpl.score' | 'bpl.settings' | 'matches.score' | 'lottery.manage' | 'bpl.view'

export type Access = { id: string; full_name: string; mobile: string | null; email: string | null; roles: string[]; permissions: Permission[] }

/** Roles and permissions always come from the database, never from the token or the client. */
export const getAccess = cache(async (): Promise<Access | null> => {
  const { data } = await (await db()).rpc('my_access')
  return data ?? null
})

export const can = (access: Access | null, ...any: Permission[]) => !!access && any.some((p) => access.permissions.includes(p))
export const isStaff = (access: Access | null) => !!access && access.roles.some((r) => r !== 'member')

export async function requirePage(...any: Permission[]) {
  const access = await getAccess()
  if (!access) redirect('/login?next=/admin')
  if (!isStaff(access)) redirect('/portal')
  if (any.length && !can(access, ...any)) redirect('/admin?denied=1')
  return access
}

export const getMyMember = cache(async (): Promise<Row | null> => {
  const access = await getAccess()
  if (!access) return null
  const { data } = await (await db()).from('members').select('*').eq('user_id', access.id).maybeSingle()
  return data
})
