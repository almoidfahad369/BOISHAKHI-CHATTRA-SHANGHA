'use server'
import { callRpc, fail, failCode } from '@/lib/action'
import { getMyMember } from '@/lib/auth'
import { apply } from '@/lib/bpl/schemas'
import { adminDb } from '@/lib/supabase/server'
import { inspectFile } from '@/lib/uploads'
import type { ActionResult } from '@/lib/utils'

/** A member asks to play this season. Without a new photo the one on the member card is used. */
export async function applyToBpl(form: FormData): Promise<ActionResult<string>> {
  const member = await getMyMember()
  if (!member?.user_id || member.verification_status !== 'approved' || !member.is_active) return failCode('MEMBER_NOT_APPROVED')
  const values = apply.omit({ photo_url: true }).safeParse(Object.fromEntries([...form].filter(([k]) => k !== 'photo')))
  if (!values.success) return failCode('INVALID_INPUT')
  let path = ''; const files = adminDb().storage.from('member-docs')
  try {
    const photo = await inspectFile(form.get('photo'), false)
    if (photo) { path = `${member.user_id}/bpl-${crypto.randomUUID()}.${photo.extension}`; const { error } = await files.upload(path, photo.bytes, { contentType: photo.type }); if (error) { path = ''; throw error } }
  } catch (e) { return fail(e as Error) }
  const result = await callRpc<string>('bpl_apply', { p: { ...values.data, photo_url: path && `member-docs/${path}` } })
  if (!result.ok && path) await files.remove([path])
  return result
}
