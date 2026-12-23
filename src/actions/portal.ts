'use server'
import { callRpc, fail, failCode } from '@/lib/action'
import { getMyMember } from '@/lib/auth'
import { db } from '@/lib/supabase/server'
import type { ActionResult } from '@/lib/utils'

export async function setRsvp(eventId: string, status: string): Promise<ActionResult> {
  const member = await getMyMember()
  if (!member) return failCode('FORBIDDEN')
  const { error } = await (await db()).from('event_rsvps').upsert({ event_id: eventId, member_id: member.id, status, updated_at: new Date().toISOString() }, { onConflict: 'event_id,member_id' })
  return error ? fail(error) : { ok: true }
}

export async function sendFeedback(kind: string, subject: string, body: string): Promise<ActionResult<string>> {
  const member = await getMyMember()
  if (!member) return failCode('FORBIDDEN')
  const { data, error } = await (await db()).from('feedback').insert({ member_id: member.id, kind, subject, body }).select('tracking_no').single()
  return error ? fail(error) : { ok: true, data: data.tracking_no }
}

export const joinTournament = async (tournament: string, v: Record<string, string>) =>
  callRpc('join_tournament', { p_tournament: tournament, p_role: v.role, p_batting: v.batting ?? '', p_bowling: v.bowling ?? '', p_note: v.note ?? '' })

export async function markNotificationsRead(): Promise<ActionResult> {
  const { error } = await (await db()).from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null)
  return error ? fail(error) : { ok: true }
}
