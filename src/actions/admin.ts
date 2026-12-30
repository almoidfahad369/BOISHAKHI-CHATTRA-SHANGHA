'use server'
import { headers } from 'next/headers'
import { callRpc, fail, failCode, guard } from '@/lib/action'
import { fromLocalInput } from '@/lib/i18n'
import { getI18n } from '@/lib/i18n-server'
import { withPasswordChangeRequired, validatePasswordReset, type PasswordResetInput } from '@/lib/password-security'
import { RESOURCES, activeFields } from '@/lib/resources'
import { normalizeMobile, resourceSchema } from '@/lib/schemas'
import { adminDb, db } from '@/lib/supabase/server'
import { inspectFile } from '@/lib/uploads'
import type { ActionResult, Row } from '@/lib/utils'

export async function saveRecord(key: string, id: string | null, input: Row, fixed: Row = {}): Promise<ActionResult> {
  const resource = RESOURCES[key]
  if (!resource || !(await guard(...resource.permission))) return failCode('FORBIDDEN')
  const { t } = await getI18n()
  const fields = activeFields(resource.fields, input)
  const parsed = resourceSchema(fields, t).safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }
  const values = parsed.data as Row
  for (const f of fields) {
    if (f.type === 'datetime') values[f.name] = fromLocalInput(values[f.name])
    else if (['date', 'relation', 'image', 'url'].includes(f.type)) values[f.name] = values[f.name] || null
  }
  if (resource.scope) {
    if (!fixed[resource.scope]) return failCode('INVALID_STATUS')
    values[resource.scope] = fixed[resource.scope]
  }
  if (key === 'players') {
    if (values.team_id) values.status = 'sold'
    else if (values.status === 'sold') values.status = 'available'
  }
  const pk = resource.pk ?? 'id'
  const table = (await db()).from(resource.table)
  const { data, error } = id ? await table.update(values).eq(pk, id).select(pk) : await table.insert(values).select(pk)
  if (error) return fail(error)
  return data?.length ? { ok: true } : failCode('FORBIDDEN')
}

export async function deleteRecord(key: string, id: string): Promise<ActionResult> {
  const resource = RESOURCES[key]
  if (!resource || resource.noDelete || !(await guard(...resource.permission))) return failCode('FORBIDDEN')
  const { data, error } = await (await db()).from(resource.table).delete().eq('id', id).select('id')
  return error ? fail(error) : data?.length ? { ok: true } : failCode('FORBIDDEN')
}

export async function uploadMedia(form: FormData): Promise<ActionResult<string>> {
  const access = await guard('content.manage', 'notices.manage', 'committee.manage', 'club.manage', 'tournaments.manage', 'sports.manage', 'finance.manage', 'bpl.manage')
  if (!access) return failCode('FORBIDDEN')
  let file
  try { file = await inspectFile(form.get('file')) } catch { return failCode('FILE_INVALID') }
  if (!file) return failCode('FILE_INVALID')
  const path = `${new Date().getUTCFullYear()}/${crypto.randomUUID()}.${file.extension}`
  const { error } = await (await db()).storage.from('public-media').upload(path, file.bytes, { contentType: file.type, cacheControl: '31536000' })
  return error ? fail(error) : { ok: true, data: `public-media/${path}` }
}

const CLUB_FIELDS = ['name_bn', 'name_en', 'motto_bn', 'motto_en', 'founded_year', 'address_bn', 'address_en', 'phone', 'email', 'facebook_url', 'youtube_url', 'history_bn', 'history_en', 'mission_bn', 'mission_en', 'vision_bn', 'vision_en']
export async function saveClub(input: Row): Promise<ActionResult> {
  if (!(await guard('club.manage', 'content.manage'))) return failCode('FORBIDDEN')
  const values = Object.fromEntries(CLUB_FIELDS.filter((k) => k in input).map((k) => [k, ['phone', 'email', 'facebook_url', 'youtube_url'].includes(k) ? String(input[k]).trim() || null : k === 'founded_year' ? Number(input[k]) : String(input[k]).trim()]))
  const { data, error } = await (await db()).from('club_profile').update(values).eq('id', 1).select('id')
  return error ? fail(error) : data?.length ? { ok: true } : failCode('FORBIDDEN')
}

// ---------- members, roles ----------
export async function setMemberActive(id: string, active: boolean): Promise<ActionResult> {
  const { data, error } = await (await db()).from('members').update({ is_active: active }).eq('id', id).select('id')
  return error ? fail(error) : data?.length ? { ok: true } : failCode('FORBIDDEN')
}

export async function setRole(userId: string, roleId: number, enabled: boolean): Promise<ActionResult> {
  const access = await guard('roles.manage')
  if (!access) return failCode('FORBIDDEN')
  const table = (await db()).from('user_roles')
  const { error } = enabled ? await table.insert({ user_id: userId, role_id: roleId, assigned_by: access.id }) : await table.delete().eq('user_id', userId).eq('role_id', roleId)
  return error ? fail(error) : { ok: true }
}

export async function setUserActive(userId: string, active: boolean): Promise<ActionResult> {
  const access = await guard('roles.manage')
  if (!access || access.id === userId) return failCode('FORBIDDEN')
  const { data, error } = await (await db()).from('users').update({ is_active: active }).eq('id', userId).select('id')
  return error ? fail(error) : data?.length ? { ok: true } : failCode('FORBIDDEN')
}

export async function createStaff(input: { name: string; email: string; mobile: string; password: string; roleId: number }): Promise<ActionResult> {
  const { t } = await getI18n()
  if (!(await guard('roles.manage'))) return failCode('FORBIDDEN')
  if (input.name.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(input.email) || input.password.length < 10) return { ok: false, error: t('নাম, সঠিক ইমেইল এবং কমপক্ষে ১০ অক্ষরের পাসওয়ার্ড দিন।', 'Enter a name, a valid email and a password of at least 10 characters.') }
  const { data, error } = await adminDb().auth.admin.createUser({
    email: input.email.trim().toLowerCase(), password: input.password, email_confirm: true,
    user_metadata: { full_name: input.name.trim(), contact_email: input.email.trim(), mobile: input.mobile ? normalizeMobile(input.mobile) : undefined },
  })
  if (error || !data.user) return error?.code === 'email_exists' ? failCode('EMAIL_EXISTS') : fail(error)
  return setRole(data.user.id, input.roleId, true)
}

type ResetPasswordForUserArgs = {
  actorId: string
  targetUserId: string
  targetName?: string
  memberId?: string | null
  input: PasswordResetInput
}

const requestIp = async () => {
  const h = await headers()
  return h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0].trim() ?? h.get('x-vercel-forwarded-for')?.split(',')[0].trim() ?? 'unknown'
}

/** Supabase Auth hashes the password and invalidates Auth sessions; never log the password itself. */
const resetPasswordForUser = async ({ actorId, targetUserId, targetName, memberId = null, input }: ResetPasswordForUserArgs): Promise<ActionResult> => {
  const { t } = await getI18n()
  if (!input || typeof input !== 'object' || (input.reason !== undefined && typeof input.reason !== 'string')) return failCode('INVALID_INPUT')
  const invalid = validatePasswordReset(input.password, input.confirmPassword, 10)
  if (invalid === 'PASSWORD_TOO_SHORT') return { ok: false, error: t('কমপক্ষে ১০ অক্ষরের পাসওয়ার্ড দিন।', 'Use at least 10 characters.') }
  if (invalid === 'PASSWORD_MISMATCH') return { ok: false, error: t('দুই ঘরের পাসওয়ার্ড এক নয়।', 'The two passwords do not match.') }
  if (invalid) return failCode('INVALID_INPUT')
  const reason = input.reason?.trim() ?? ''
  if (reason.length > 500) return { ok: false, error: t('কারণ সর্বোচ্চ ৫০০ অক্ষর হতে পারবে।', 'The reason cannot exceed 500 characters.') }

  const admin = adminDb()
  const { data: target, error: readError } = await admin.auth.admin.getUserById(targetUserId)
  if (readError) return fail(readError)
  if (!target.user) return failCode('NOT_FOUND')
  const displayName = targetName || target.user.user_metadata?.full_name || target.user.email || targetUserId
  const revoke = () => admin.rpc('revoke_user_auth_sessions', { p_user_id: targetUserId })

  // Check the revocation helper before changing the password, then revoke again
  // afterwards to close the small login race window.
  const before = await revoke()
  if (before.error) return fail(before.error)
  const { error: updateError } = await admin.auth.admin.updateUserById(targetUserId, {
    password: input.password,
    app_metadata: withPasswordChangeRequired(target.user.app_metadata, input.force === true),
  })
  if (updateError) return fail(updateError)
  const after = await revoke()
  const ip = await requestIp()
  const { error: auditError } = await admin.from('audit_logs').insert({
    user_id: actorId,
    action: 'password_reset',
    table_name: 'users',
    record_id: targetUserId,
    old_data: { force_password_change: target.user.app_metadata?.force_password_change === true },
    new_data: {
      target_user_id: targetUserId,
      target_name: displayName,
      member_id: memberId,
      force_password_change: input.force === true,
      reason: reason || null,
      ip_address: ip,
      sessions_revoked: !after.error,
    },
  })
  if (after.error || auditError) {
    console.error('Password reset security step failed', { revoke: after.error, audit: auditError })
    return { ok: false, error: t('পাসওয়ার্ড আপডেট হয়েছে, কিন্তু session/audit step সম্পন্ন হয়নি। ক্লাব অফিসে যোগাযোগ করুন।', 'The password was updated, but a security/audit step did not complete. Contact the club office.') }
  }
  return { ok: true }
}

export async function resetUserPassword(userId: string, password: string): Promise<ActionResult> {
  const access = await guard('roles.manage')
  if (!access || !access.roles.includes('super_admin')) return failCode('FORBIDDEN')
  return resetPasswordForUser({
    actorId: access.id,
    targetUserId: userId,
    input: { password, confirmPassword: password, force: true, reason: 'Password reset from admin users page' },
  })
}

export async function resetMemberPassword(memberId: string, input: PasswordResetInput): Promise<ActionResult> {
  const access = await guard('roles.manage')
  if (!access || !access.roles.includes('super_admin')) return failCode('FORBIDDEN')
  const { data: member, error } = await (await db()).from('members').select('id, user_id, full_name_bn, full_name_en').eq('id', memberId).maybeSingle()
  if (error) return fail(error)
  if (!member?.user_id) {
    const { t } = await getI18n()
    return { ok: false, error: t('এই সদস্যের login account linked নেই।', 'This member has no linked login account.') }
  }
  return resetPasswordForUser({
    actorId: access.id,
    targetUserId: member.user_id,
    targetName: member.full_name_bn || member.full_name_en,
    memberId: member.id,
    input,
  })
}

// ---------- attendance, feedback ----------
export async function markAttendance(eventId: string, marks: Record<string, string>): Promise<ActionResult> {
  const access = await guard('attendance.manage')
  if (!access) return failCode('FORBIDDEN')
  const rows = Object.entries(marks).map(([member_id, status]) => ({ event_id: eventId, member_id, status, marked_by: access.id, marked_at: new Date().toISOString() }))
  if (!rows.length) return { ok: true }
  const { error } = await (await db()).from('attendance_records').upsert(rows, { onConflict: 'event_id,member_id' })
  return error ? fail(error) : { ok: true }
}
export const respondFeedback = async (id: string, status: string, response: string) => callRpc('respond_feedback', { p_id: id, p_status: status, p_response: response })

// ---------- finance ----------
export async function recordTransaction(input: Row): Promise<ActionResult<{ id: string; receipt_no: string }>> {
  if (!(await guard('finance.manage'))) return failCode('FORBIDDEN')
  const amount = Number(input.amount)
  const { t } = await getI18n()
  if (!(amount > 0)) return { ok: false, error: t('সঠিক টাকার পরিমাণ লিখুন।', 'Enter a valid amount.') }
  const values = {
    kind: input.kind, category: input.category, amount, method: input.method || 'cash', reference: input.reference ?? '', description: input.description ?? '', party_name: input.party_name ?? '',
    member_id: input.member_id || null, member_fee_id: input.member_fee_id || null, sponsor_id: input.sponsor_id || null, tournament_id: input.tournament_id || null, ...(input.occurred_on ? { occurred_on: input.occurred_on } : {}),
  }
  const { data, error } = await (await db()).from('finance_transactions').insert(values).select('id, receipt_no').single()
  return error ? fail(error) : { ok: true, data }
}
export const voidTransaction = async (id: string, reason: string) => callRpc('void_transaction', { p_id: id, p_reason: reason })
export const generateFees = async (plan: string, period: string, due: string) => callRpc<number>('generate_member_fees', { p_plan: plan, p_period: period, p_due: due })
export async function waiveFee(id: string, waived: boolean): Promise<ActionResult> {
  const { data, error } = await (await db()).from('member_fees').update({ is_waived: waived }).eq('id', id).select('id')
  return error ? fail(error) : data?.length ? { ok: true } : failCode('FORBIDDEN')
}
