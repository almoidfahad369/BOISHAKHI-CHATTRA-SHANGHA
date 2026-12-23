import 'server-only'
import { redirect } from 'next/navigation'
import { getAccess, getMyMember } from './auth'

/** Every portal page except the dashboard and notifications is for approved, active members only. */
export async function requireMember() {
  const access = await getAccess()
  if (!access) redirect('/login?next=/portal')
  const member = await getMyMember()
  if (!member || member.verification_status !== 'approved' || !member.is_active) redirect('/portal')
  return { access, member }
}
