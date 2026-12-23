import Link from 'next/link'
import { notFound } from 'next/navigation'
import { setMemberActive } from '@/actions/admin'
import { ConfirmButton } from '@/components/confirm-button'
import { MemberCard } from '@/components/member-card'
import { Avatar, Badge, PageHead, Panel, Table } from '@/components/ui/display'
import { can, requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { cardData, privateUrl } from '@/lib/member-card'
import { db } from '@/lib/supabase/server'

export default async function Member({ params }: { params: Promise<{ id: string }> }) {
  const access = await requirePage('members.view'); const [{ t, f }, client, { id }] = await Promise.all([getI18n(), db(), params])
  const { data: m } = await client.from('members').select('*').eq('id', id).maybeSingle(); if (!m) notFound()
  const money = can(access, 'finance.manage', 'reports.view')
  const [{ data: area }, photo, proof, { data: fees }, { data: played }, { data: posts }] = await Promise.all([client.from('areas').select('*').eq('id', m.area_id).maybeSingle(), privateUrl(m.photo_url), privateUrl(m.nid_or_birth_cert_url), money ? client.from('member_fee_status').select('*').eq('member_id', id).order('due_date', { ascending: false }).limit(12) : Promise.resolve({ data: null }), client.from('player_stats').select('*').eq('member_id', id), client.from('committee_directory').select('*').eq('member_id', id)])
  const facts: [string, React.ReactNode][] = [[t('মোবাইল', 'Mobile'), m.mobile], [t('ইমেইল', 'Email'), m.email], [t('পিতা', 'Father'), m.father_name], [t('মাতা', 'Mother'), m.mother_name], [t('জন্ম তারিখ', 'Date of birth'), f.date(m.dob)], [t('রক্তের গ্রুপ', 'Blood group'), m.blood_group], [t('পেশা', 'Occupation'), m.profession], [t('এলাকা', 'Area'), `${f.pick(area)}${m.custom_locality ? `: ${m.custom_locality}` : ''}`], [t('ঠিকানা', 'Address'), m.full_address], [t('যোগদান', 'Joined'), f.date(m.joined_date)], [t('প্রমাণপত্র', 'Proof'), proof ? <a key="p" href={proof} target="_blank" rel="noopener" className="font-semibold text-brand underline underline-offset-4">{t('খুলুন', 'Open')}</a> : t('দেওয়া হয়নি', 'Not provided')]]
  const tournaments = played?.length ? (await client.from('tournament_list').select('id, name_bn, name_en').in('id', played.map((x) => x.tournament_id))).data : []
  return (
    <><Link href="/admin/members" className="font-semibold text-brand hover:underline">{t('সদস্য তালিকা', 'All members')}</Link>
      <PageHead title={f.pick(m, 'full_name')} action={m.verification_status === 'approved' && can(access, 'members.review') && <ConfirmButton size="md" danger={m.is_active} title={m.is_active ? t('সদস্যপদ নিষ্ক্রিয় করবেন?', 'Deactivate this membership?') : t('সদস্যপদ চালু করবেন?', 'Reactivate this membership?')} body={m.is_active ? t('পোর্টাল বন্ধ হবে এবং কিউআর স্ক্যানে কার্ড নিষ্ক্রিয় দেখাবে।', 'The portal closes and the QR code shows the card as inactive.') : t('পোর্টাল ও কার্ড আবার চালু হবে।', 'The portal and card work again.')} confirm={m.is_active ? t('নিষ্ক্রিয় করুন', 'Deactivate') : t('চালু করুন', 'Reactivate')} action={setMemberActive.bind(null, id, !m.is_active)}>{m.is_active ? t('নিষ্ক্রিয় করুন', 'Deactivate') : t('চালু করুন', 'Reactivate')}</ConfirmButton>}><span className="tnum">{m.membership_id ?? m.application_no}</span> <Badge tone={m.is_active ? TONE[m.verification_status] : 'neutral'}>{m.is_active ? label('memberStatus', m.verification_status, t) : t('নিষ্ক্রিয়', 'Inactive')}</Badge></PageHead>
      <div className="grid gap-5"><Panel><div className="flex flex-col gap-6 sm:flex-row"><Avatar src={photo} name={f.pick(m, 'full_name')} className="h-44 w-36 rounded-lg text-5xl" /><dl className="grid flex-1 gap-x-8 sm:grid-cols-2">{facts.map(([k, v]) => <div key={k} className="grid grid-cols-[7rem_1fr] gap-2 border-t py-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 break-words font-medium">{v || '—'}</dd></div>)}</dl></div></Panel>
        {m.verification_status === 'approved' && <Panel title={t('সদস্য কার্ড', 'Member card')}><MemberCard card={await cardData(m, area)} /></Panel>}
        {!!posts?.length && <Panel title={t('কমিটিতে দায়িত্ব', 'Committee posts')}><ul>{posts.map((p) => <li key={p.id}>{f.pick(p, 'title')}, {f.pick(p, 'committee')}</li>)}</ul></Panel>}
        {!!played?.length && <Panel flush title={t('খেলার রেকর্ড', 'Playing record')}><Table caption={t('খেলার রেকর্ড', 'Playing record')} head={[t('টুর্নামেন্ট', 'Tournament'), t('দল', 'Team'), t('রান', 'Runs'), t('উইকেট', 'Wickets'), t('গোল', 'Goals')]}>{played.map((x) => <tr key={x.player_id}><td className="font-semibold">{f.pick(tournaments?.find((y) => y.id === x.tournament_id))}</td><td>{f.pick(x, 'team') || '—'}</td><td className="tnum">{f.num(x.runs)}</td><td className="tnum">{f.num(x.wickets)}</td><td className="tnum">{f.num(x.goals)}</td></tr>)}</Table></Panel>}
        {!!fees?.length && <Panel flush title={t('চাঁদা', 'Fees')}><Table caption={t('চাঁদা', 'Fees')} head={[t('চাঁদা', 'Fee'), t('সময়কাল', 'Period'), t('পরিমাণ', 'Amount'), t('পরিশোধ', 'Paid'), t('অবস্থা', 'Status')]}>{fees.map((x) => <tr key={x.id}><td className="font-semibold">{f.pick(x, 'plan')}</td><td>{f.digits(x.period)}</td><td className="tnum">{f.money(x.amount)}</td><td className="tnum">{f.money(x.paid)}</td><td><Badge tone={TONE[x.status]}>{label('feeStatus', x.status, t)}</Badge></td></tr>)}</Table></Panel>}</div></>
  )
}
