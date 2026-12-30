'use server'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { fail, failCode, withinLimit } from '@/lib/action'
import { getAccess, isStaff } from '@/lib/auth'
import { LOCALE_COOKIE } from '@/lib/i18n'
import { getI18n } from '@/lib/i18n-server'
import { passwordChangeRequired, validatePasswordReset, withPasswordChangeRequired } from '@/lib/password-security'
import { isMobile, normalizeMobile } from '@/lib/schemas'
import { adminDb, db } from '@/lib/supabase/server'
import type { ActionResult } from '@/lib/utils'

export async function setLocale(locale: string) {
  (await cookies()).set(LOCALE_COOKIE, locale === 'en' ? 'en' : 'bn', { maxAge: 31_536_000, path: '/', sameSite: 'lax' })
}

export async function login(identifier: string, password: string): Promise<ActionResult<{ staff: boolean; passwordChangeRequired: boolean }>> {
  const { t } = await getI18n()
  if (!(await withinLimit('login', 12, 600))) return failCode('RATE_LIMITED')
  let email = String(identifier).trim().toLowerCase()
  if (isMobile(email)) {
    const admin = adminDb()
    const { data: user } = await admin.from('users').select('id').eq('mobile', normalizeMobile(email)).maybeSingle()
    email = user ? (await admin.auth.admin.getUserById(user.id)).data.user?.email ?? '' : ''
  }
  const wrong = { ok: false as const, error: t('মোবাইল/ইমেইল অথবা পাসওয়ার্ড মিলছে না।', 'The mobile/email or password is not correct.') }
  if (!email) return wrong
  const { data: authData, error } = await (await db()).auth.signInWithPassword({ email, password: String(password) })
  if (error) return wrong
  const access = await getAccess()
  if (!access) {
    await (await db()).auth.signOut({ scope: 'local' })
    return { ok: false, error: t('অ্যাকাউন্টটি বন্ধ আছে। ক্লাব কার্যালয়ে যোগাযোগ করুন।', 'This account is disabled. Contact the club office.') }
  }
  return { ok: true, data: { staff: isStaff(access), passwordChangeRequired: passwordChangeRequired(authData.user?.app_metadata) } }
}

export async function logout() {
  await (await db()).auth.signOut({ scope: 'local' })
  redirect('/')
}

export async function changePassword(password: string): Promise<ActionResult> {
  const { t } = await getI18n()
  if (String(password).length < 8) return { ok: false, error: t('কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।', 'Use at least 8 characters.') }
  const { error } = await (await db()).auth.updateUser({ password: String(password) })
  return error ? { ok: false, error: t('পাসওয়ার্ড বদলানো যায়নি। আবার লগইন করে চেষ্টা করুন।', 'The password was not changed. Log in again and retry.') } : { ok: true }
}

/** Complete the admin-forced temporary-password flow without trusting client metadata. */
export async function completeForcedPasswordChange(password: string, confirmPassword: string): Promise<ActionResult> {
  const { t } = await getI18n()
  const invalid = validatePasswordReset(password, confirmPassword, 8)
  if (invalid === 'PASSWORD_TOO_SHORT') return { ok: false, error: t('কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।', 'Use at least 8 characters.') }
  if (invalid === 'PASSWORD_MISMATCH') return { ok: false, error: t('দুই ঘরের পাসওয়ার্ড এক নয়।', 'The two passwords do not match.') }
  if (invalid) return failCode('INVALID_INPUT')

  const client = await db()
  const { data: { user }, error } = await client.auth.getUser()
  if (error || !user) return failCode('SIGNED_OUT')
  const admin = adminDb()
  const { data: target, error: readError } = await admin.auth.admin.getUserById(user.id)
  if (readError) return fail(readError)
  if (!target.user) return failCode('NOT_FOUND')
  if (!passwordChangeRequired(target.user.app_metadata)) return failCode('FORBIDDEN')

  const revoke = () => admin.rpc('revoke_user_auth_sessions', { p_user_id: user.id })
  const before = await revoke()
  if (before.error) return fail(before.error)
  const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
    password,
    app_metadata: withPasswordChangeRequired(target.user.app_metadata, false),
  })
  if (updateError) return fail(updateError)
  const after = await revoke()
  if (after.error) return { ok: false, error: t('পাসওয়ার্ড আপডেট হয়েছে, কিন্তু session revoke করা যায়নি। আবার লগইন করে চেষ্টা করুন।', 'The password was updated, but sessions could not be revoked. Log in again and retry.') }
  return { ok: true }
}
