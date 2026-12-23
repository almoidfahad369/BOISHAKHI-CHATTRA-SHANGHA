'use server'
import { after } from 'next/server'
import { callRpc, fail, failCode, withinLimit } from '@/lib/action'
import { getI18n } from '@/lib/i18n-server'
import { dispatchOutbox } from '@/lib/notify'
import { normalizeMobile, registrationSchema } from '@/lib/schemas'
import { adminDb } from '@/lib/supabase/server'
import { inspectFile } from '@/lib/uploads'
import type { ActionResult, Row } from '@/lib/utils'

const LOGIN_DOMAIN = 'members.bcs.internal'

/** Public application: validates, creates the login, stores the files, then writes the application. Any failure rolls everything back. */
export async function submitApplication(form: FormData): Promise<ActionResult<{ application_no: string; strict: boolean }>> {
  const { t } = await getI18n()
  if (!(await withinLimit('register', 6, 3600))) return failCode('RATE_LIMITED')
  const parsed = registrationSchema(t).safeParse({ ...Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string')), consent: form.get('consent') === 'true' })
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }
  const { password, consent: _consent, ...values } = parsed.data
  void _consent

  let photo, proof
  try {
    photo = await inspectFile(form.get('photo'), false)
    proof = await inspectFile(form.get('proof'))
  } catch { return failCode('FILE_INVALID') }
  if (!photo) return { ok: false, error: t('আপনার ছবি দিন।', 'Add your photo.') }

  const admin = adminDb()
  const [{ data: area }, { data: taken }] = await Promise.all([
    admin.from('areas').select('is_active, is_other').eq('id', values.area_id).maybeSingle(),
    admin.from('members').select('id').eq('mobile', values.mobile).maybeSingle(),
  ])
  if (!area?.is_active) return failCode('AREA_INACTIVE')
  if (area.is_other && values.custom_locality.length < 2) return failCode('LOCALITY_REQUIRED')
  if (taken) return failCode('MOBILE_EXISTS')

  // The login id is the mobile number; the applicant's email stays contact information until they prove ownership.
  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email: `${values.mobile}@${LOGIN_DOMAIN}`, password, email_confirm: true, user_metadata: { full_name: values.full_name_bn, mobile: values.mobile, contact_email: values.email },
  })
  if (authError || !created.user) return failCode('MOBILE_EXISTS')
  const uid = created.user.id
  const paths: string[] = []
  const rollback = async () => {
    if (paths.length) await admin.storage.from('member-docs').remove(paths)
    await admin.auth.admin.deleteUser(uid)
  }
  const store = async (name: string, file: NonNullable<typeof photo>) => {
    const path = `${uid}/${name}-${crypto.randomUUID()}.${file.extension}`
    const { error } = await admin.storage.from('member-docs').upload(path, file.bytes, { contentType: file.type })
    if (error) throw error
    paths.push(path)
    return `member-docs/${path}`
  }
  try {
    const photo_url = await store('photo', photo)
    const nid_or_birth_cert_url = proof ? await store('proof', proof) : null
    const { data, error } = await admin.rpc('submit_membership_application', { p: { ...values, user_id: uid, photo_url, nid_or_birth_cert_url } })
    if (error) throw error
    after(() => dispatchOutbox())
    return { ok: true, data: data as { application_no: string; strict: boolean } }
  } catch (error) {
    await rollback()
    return fail(error as Error)
  }
}

export async function checkApplication(applicationNo: string, mobile: string): Promise<ActionResult<Row | null>> {
  if (!(await withinLimit('status', 20, 600))) return failCode('RATE_LIMITED')
  const { data, error } = await adminDb().rpc('application_status', { p_application_no: String(applicationNo), p_mobile: normalizeMobile(String(mobile)) })
  return error ? fail(error) : { ok: true, data }
}

const notifyAfter = async <D>(result: Promise<ActionResult<D>>) => { const r = await result; if (r.ok) after(() => dispatchOutbox()); return r }
export const verifyArea = async (id: string, note: string) => callRpc('verify_member_area', { p_member: id, p_note: note })
export const approveMember = async (id: string) => notifyAfter(callRpc<string>('approve_member', { p_member: id }))
export const rejectMember = async (id: string, reason: string) => notifyAfter(callRpc('reject_member', { p_member: id, p_reason: reason }))
export const reviewChange = async (id: string, approve: boolean, note: string) => callRpc('review_profile_change', { p_request: id, p_approve: approve, p_note: note })
export const resubmitApplication = async (area: string, locality: string, address: string) => callRpc('resubmit_my_application', { p_area: area, p_locality: locality, p_address: address })
export const updateProfile = async (values: Record<string, string>) => callRpc('update_my_profile', { p: values })
export async function requestChange(changes: Record<string, string>, reason: string) {
  return callRpc('request_profile_change', { p_changes: changes.mobile ? { ...changes, mobile: normalizeMobile(changes.mobile) } : changes, p_reason: reason })
}
