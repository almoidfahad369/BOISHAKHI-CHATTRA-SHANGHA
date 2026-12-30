import Link from 'next/link'
import { MemberPasswordReset } from '@/components/admin/member-password-reset'
import { SearchForm } from '@/components/admin/search-form'
import { Button } from '@/components/ui/button'
import { Badge, Empty, PageHead, Panel, Table } from '@/components/ui/display'
import { Select } from '@/components/ui/form'
import { Pager } from '@/components/ui/pager'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { OPTIONS, TONE, label } from '@/lib/labels'
import { db } from '@/lib/supabase/server'

const SIZE = 30
export default async function Members({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const access = await requirePage('members.view'); const canResetPassword = access.roles.includes('super_admin'); const [{ t, f }, client, q] = await Promise.all([getI18n(), db(), searchParams]); const page = Math.max(1, Number(q.page) || 1); const status = q.status ?? 'approved'
  const { data: areas } = await client.from('areas').select('*').order('sort_order')
  let query = client.from('members').select('*', { count: 'exact' }); const term = (q.q ?? '').replace(/[%,()*\\"]/g, ' ').trim()
  if (term) query = query.or(['full_name_bn', 'full_name_en', 'mobile', 'membership_id', 'application_no'].map((c) => `${c}.ilike.%${term}%`).join(','))
  if (status === 'inactive') query = query.eq('is_active', false); else if (status !== 'all') query = query.eq('verification_status', status)
  if (areas?.some((a) => a.id === q.area)) query = query.eq('area_id', q.area!)
  const { data, count } = await query.order('membership_id', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1)
  const base = `/admin/members?${new URLSearchParams(Object.entries({ q: q.q, status: q.status, area: q.area }).filter((x): x is [string, string] => !!x[1]))}`
  return (
    <><PageHead title={t('সদস্য তালিকা', 'Members')} action={<Button asChild variant="outline"><a href="/api/export/members" download>{t('এক্সেল ফাইল (CSV)', 'Export CSV')}</a></Button>}>{t(`${f.num(count)} জন পাওয়া গেছে`, `${f.num(count)} found`)}</PageHead>
      <SearchForm q={q.q} placeholder={t('নাম, মোবাইল বা সদস্য নম্বর', 'Name, mobile or member ID')}><Select name="status" defaultValue={status} aria-label={t('অবস্থা', 'Status')} className="w-44"><option value="all">{t('সব অবস্থা', 'All statuses')}</option>{OPTIONS.memberStatus.map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}<option value="inactive">{t('নিষ্ক্রিয়', 'Inactive')}</option></Select><Select name="area" defaultValue={q.area ?? ''} aria-label={t('এলাকা', 'Area')} className="w-44"><option value="">{t('সব এলাকা', 'All areas')}</option>{areas?.map((a) => <option key={a.id} value={a.id}>{f.pick(a)}</option>)}</Select></SearchForm>
      <Panel flush>{data?.length ? <Table caption={t('সদস্য তালিকা', 'Members')} head={[t('নাম', 'Name'), t('সদস্য নম্বর', 'Member ID'), t('মোবাইল', 'Mobile'), t('এলাকা', 'Area'), t('ধরন', 'Type'), t('অবস্থা', 'Status'), ...(canResetPassword ? [t('পাসওয়ার্ড', 'Password')] : [])]}>
        {data.map((m) => <tr key={m.id}><td className="min-w-44"><Link href={`/admin/members/${m.id}`} className="font-semibold text-brand hover:underline">{f.pick(m, 'full_name')}</Link></td><td className="tnum whitespace-nowrap">{m.membership_id ?? m.application_no}</td><td className="tnum">{m.mobile}</td><td className="whitespace-nowrap">{f.pick(areas?.find((a) => a.id === m.area_id))}</td><td className="whitespace-nowrap">{label('membershipType', m.membership_type, t)}</td><td><Badge tone={m.is_active ? TONE[m.verification_status] : 'neutral'}>{m.is_active ? label('memberStatus', m.verification_status, t) : t('নিষ্ক্রিয়', 'Inactive')}</Badge></td>{canResetPassword && <td>{m.user_id ? <MemberPasswordReset memberId={m.id} memberName={f.pick(m, 'full_name')} userId={m.user_id} /> : <span className="text-muted-foreground">—</span>}</td>}</tr>)}
      </Table> : <Empty title={t('কোনো সদস্য মেলেনি', 'No members match')}>{t('অন্য নাম বা নম্বর দিয়ে খুঁজুন।', 'Try another name or number.')}</Empty>}</Panel>
      <Pager page={page} size={SIZE} total={count ?? 0} base={base} /></>
  )
}
