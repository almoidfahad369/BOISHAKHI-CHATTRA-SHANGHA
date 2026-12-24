import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { Shell, type NavGroup, type NavItem } from '@/components/shell'
import { can, getMyMember, requirePage, type Permission } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'

export const metadata: Metadata = { robots: { index: false } }
/** The menu is filtered by permission. Every page and action checks it again. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const [{ t, f }, access, client] = await Promise.all([getI18n(), requirePage(), db()])
  const see = can(access, 'members.review', 'members.approve')
  const zero = Promise.resolve({ count: 0 })
  const [unread, queue, changes, feedback, roles, member, bpl, proposals] = await Promise.all([
    client.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', access.id).is('read_at', null),
    see ? client.from('members').select('id', { count: 'exact', head: true }).in('verification_status', can(access, 'members.review') ? ['pending', 'area_verified'] : ['area_verified']) : zero,
    can(access, 'members.review') ? client.from('member_change_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending') : zero,
    can(access, 'feedback.manage') ? client.from('feedback').select('id', { count: 'exact', head: true }).eq('status', 'open') : zero,
    client.from('roles').select('*').order('id'), getMyMember(),
    can(access, 'bpl.manage') ? client.from('bpl_applications').select('id', { count: 'exact', head: true }).eq('status', 'pending') : zero,
    can(access, 'bpl.manage', 'tournaments.manage') ? client.from('team_change_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending') : zero,
  ])
  const item = (need: Permission[], href: string, label: string, icon: NavItem['icon'], count?: number | null): NavItem[] => (can(access, ...need) ? [{ href, label, icon, count: count ?? 0 }] : [])
  const groups: NavGroup[] = [
    { items: [{ href: '/admin', label: t('ড্যাশবোর্ড', 'Dashboard'), icon: 'home' }] },
    { title: t('সদস্য', 'Members'), items: [...item(['members.review', 'members.approve'], '/admin/applications', t('আবেদন অনুমোদন', 'Applications'), 'approve', (queue.count ?? 0) + (changes.count ?? 0)), ...item(['members.view'], '/admin/members', t('সদস্য তালিকা', 'Members'), 'members'), ...item(['areas.manage'], '/admin/manage/areas', t('এলাকা', 'Areas'), 'pin')] },
    { title: t('খেলা', 'Sport'), items: [...item(['tournaments.manage', 'sports.manage'], '/admin/tournaments', t('টুর্নামেন্ট', 'Tournaments'), 'trophy'), ...item(['scoring.manage', 'matches.score'], '/admin/scoring', t('লাইভ স্কোরিং', 'Live scoring'), 'live'), ...(can(access, 'bpl.manage') ? item(['bpl.manage'], '/admin/bpl', t('BPL ব্যবস্থাপনা', 'BPL Management'), 'bpl', bpl.count) : item(['bpl.score'], '/admin/bpl/scoring', t('BPL স্কোরিং', 'BPL scoring'), 'bpl')), ...item(['bpl.manage', 'tournaments.manage'], '/admin/team-requests', t('দলের প্রস্তাব', 'Team proposals'), 'members', proposals.count), ...item(['tournaments.manage', 'sports.manage'], '/admin/manage/venues', t('ভেন্যু', 'Venues'), 'building'), ...item(['sports.manage'], '/admin/manage/sports', t('খেলার ধরন', 'Sports'), 'sport')] },
    { title: t('ক্লাব', 'Club'), items: [...item(['committee.manage'], '/admin/committee', t('কমিটি', 'Committee'), 'award'), ...item(['events.manage'], '/admin/manage/events', t('ইভেন্ট ও সভা', 'Events'), 'calendar'), ...item(['attendance.manage'], '/admin/attendance', t('উপস্থিতি', 'Attendance'), 'attendance'), ...item(['notices.manage'], '/admin/manage/notices', t('নোটিশ', 'Notices'), 'notice'), ...item(['feedback.manage'], '/admin/feedback', t('অভিযোগ ও পরামর্শ', 'Feedback'), 'feedback', feedback.count)] },
    { title: t('ওয়েবসাইট', 'Website'), items: [...item(['content.manage'], '/admin/manage/news', t('সংবাদ', 'News'), 'news'), ...item(['content.manage'], '/admin/manage/gallery', t('গ্যালারি', 'Gallery'), 'images'), ...item(['club.manage', 'content.manage'], '/admin/club', t('ক্লাব পরিচিতি', 'Club profile'), 'building'), ...item(['club.manage', 'content.manage'], '/admin/manage/timeline', t('টাইমলাইন', 'Timeline'), 'history')] },
    { title: t('হিসাব ও রিপোর্ট', 'Finance and reports'), items: [...item(['finance.manage'], '/admin/finance', t('আয়-ব্যয় ও চাঁদা', 'Finance and fees'), 'money'), ...item(['finance.manage'], '/admin/manage/sponsors', t('স্পনসর', 'Sponsors'), 'award'), ...item(['reports.view'], '/admin/reports', t('রিপোর্ট', 'Reports'), 'chart')] },
    { title: t('সিস্টেম', 'System'), items: [...item(['roles.manage'], '/admin/users', t('অ্যাডমিন ও রোল', 'Admins and roles'), 'roles'), ...item(['notifications.view'], '/admin/messages', t('এসএমএস ও ইমেইল', 'SMS and email'), 'send'), ...item(['audit.view'], '/admin/audit', t('অডিট লগ', 'Audit log'), 'history'), ...item(['backup.export'], '/admin/backup', t('ব্যাকআপ', 'Backup'), 'backup')] },
  ].filter((g) => g.items.length) as NavGroup[]
  return <Shell groups={groups} home="/admin" name={access.full_name} role={(roles.data ?? []).filter((r) => access.roles.includes(r.key) && (r.key !== 'member' || access.roles.length === 1)).map((r) => f.pick(r)).join(', ')} unread={unread.count ?? 0} swap={member ? { href: '/portal', label: t('সদস্য পোর্টাল', 'Member portal') } : undefined}>{children}</Shell>
}
