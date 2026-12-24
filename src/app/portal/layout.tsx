import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { LiveRefresh } from '@/components/live-refresh'
import { Shell, type NavItem } from '@/components/shell'
import { getAccess, getMyMember, isStaff } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'

export const metadata: Metadata = { robots: { index: false } }
export default async function PortalLayout({ children }: { children: ReactNode }) {
  const [{ t, f }, access, member] = await Promise.all([getI18n(), getAccess(), getMyMember()])
  if (!access) redirect('/login?next=/portal')
  const { count } = await (await db()).from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', access.id).is('read_at', null)
  const client = await db(); const ok = member?.verification_status === 'approved' && member.is_active
  const [{ data: a }, { data: b }] = ok ? await Promise.all([client.from('teams').select('id').eq('team_admin_id', member.id).limit(1), client.from('bpl_teams').select('id').eq('team_admin_id', member.id).is('deleted_at', null).limit(1)]) : [{ data: [] }, { data: [] }]
  const items: NavItem[] = [{ href: '/portal', label: t('ড্যাশবোর্ড', 'Dashboard'), icon: 'home' }, ...(ok ? [
    { href: '/portal/card', label: t('সদস্য কার্ড', 'Member card'), icon: 'card' }, { href: '/portal/profile', label: t('প্রোফাইল', 'Profile'), icon: 'profile' }, { href: '/portal/fees', label: t('চাঁদা ও রসিদ', 'Fees and receipts'), icon: 'wallet' },
    { href: '/portal/tournaments', label: t('টুর্নামেন্ট', 'Tournaments'), icon: 'trophy' }, { href: '/portal/bpl', label: 'BPL', icon: 'bpl' }, ...(a?.length || b?.length ? [{ href: '/portal/team', label: t('আমার দল', 'My team'), icon: 'members' }] : []), { href: '/portal/events', label: t('ইভেন্ট ও সভা', 'Events and meetings'), icon: 'calendar' }, { href: '/portal/notices', label: t('নোটিশ', 'Notices'), icon: 'notice' }, { href: '/portal/feedback', label: t('অভিযোগ ও পরামর্শ', 'Complaints and ideas'), icon: 'feedback' },
  ] as NavItem[] : []), { href: '/portal/notifications', label: t('বার্তা', 'Notifications'), icon: 'bell', count: count ?? 0 }]
  return <Shell groups={[{ items }]} home="/portal" name={member ? f.pick(member, 'full_name') : access.full_name} role={member?.membership_id ?? member?.application_no ?? t('ক্লাব কর্মকর্তা', 'Club staff')} unread={count ?? 0} swap={isStaff(access) ? { href: '/admin', label: t('অ্যাডমিন প্যানেল', 'Admin panel') } : undefined}><LiveRefresh tables={['notifications']} filter={`user_id=eq.${access.id}`} poll={90} />{children}</Shell>
}
