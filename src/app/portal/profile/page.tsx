import { PasswordForm, ProfileForm, RequestChangeForm } from '@/components/portal/profile-forms'
import { Badge, PageHead, Panel } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'
import { TONE } from '@/lib/labels'
import { requireMember } from '@/lib/portal'
import { db } from '@/lib/supabase/server'

export default async function Profile() {
  const [{ t, f }, { member }, client] = await Promise.all([getI18n(), requireMember(), db()])
  const [{ data: areas }, { data: requests }] = await Promise.all([client.from('areas').select('*').order('sort_order'), client.from('member_change_requests').select('*').eq('member_id', member.id).order('created_at', { ascending: false }).limit(5)])
  const pick = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, member[k] ?? '']))
  const status: Record<string, string> = { pending: t('অপেক্ষমাণ', 'Pending'), approved: t('অনুমোদিত', 'Approved'), rejected: t('অনুমোদিত হয়নি', 'Declined') }
  return (
    <><PageHead title={t('প্রোফাইল', 'Profile')} />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel title={t('সাধারণ তথ্য', 'General details')}><ProfileForm value={pick(['father_name', 'mother_name', 'profession', 'email', 'blood_group'])} /></Panel>
        <Panel title={t('পরিচয় ও ঠিকানা', 'Identity and address')}><p className="mb-4 text-muted-foreground">{t('এসব তথ্য বদলাতে মেম্বার অ্যাডমিনের অনুমোদন লাগে।', 'A Member Admin must approve changes to these details.')}</p>
          {requests?.map((r) => <div key={r.id} className="mb-3 flex items-start justify-between gap-3 rounded-md bg-muted px-4 py-3"><p>{t('পরিবর্তনের অনুরোধ', 'Change request')}, {f.date(r.created_at)}{r.review_note && <span className="block text-muted-foreground">{r.review_note}</span>}</p><Badge tone={TONE[r.status]}>{status[r.status]}</Badge></div>)}
          {!requests?.some((r) => r.status === 'pending') && <RequestChangeForm areas={(areas ?? []).filter((a) => a.is_active || a.id === member.area_id)} value={pick(['full_name_bn', 'full_name_en', 'dob', 'mobile', 'membership_type', 'area_id', 'custom_locality', 'full_address'])} />}</Panel>
        <Panel title={t('পাসওয়ার্ড বদলান', 'Change password')}><PasswordForm /></Panel>
      </div></>
  )
}
