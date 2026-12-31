import Link from 'next/link'
import { ResubmitForm } from '@/components/portal/resubmit-form'
import { MyLive } from '@/components/live/live-home'
import { NoticeList } from '@/components/site/notice-list'
import { Button } from '@/components/ui/button'
import { Avatar, Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { WorkflowSteps } from '@/components/workflow-steps'
import { getAccess, getMyMember, isStaff } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { getActive } from '@/lib/live/data'
import { privateUrl } from '@/lib/member-card'
import { db } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'

export default async function Portal() {
  const [{ t, f }, access, member, client] = await Promise.all([getI18n(), getAccess(), getMyMember(), db()])
  if (!member) return <Panel><Empty title={t('এই অ্যাকাউন্টের সাথে কোনো সদস্যপদ যুক্ত নেই', 'No membership is linked to this account')} action={isStaff(access) ? <Button asChild><Link href="/admin">{t('অ্যাডমিন প্যানেল', 'Admin panel')}</Link></Button> : undefined}>{access?.full_name}</Empty></Panel>
  const { data: areas } = await client.from('areas').select('*').order('sort_order')
  const area = areas?.find((a) => a.id === member.area_id)
  if (member.verification_status !== 'approved' || !member.is_active) return (
    <div className="max-w-3xl"><PageHead title={t('আবেদনের অবস্থা', 'Application status')}>{t('আবেদন নম্বর', 'Application number')} {member.application_no}</PageHead>
      <Panel>{member.is_active ? <WorkflowSteps status={member.verification_status} reason={member.rejection_reason} /> : <p className="font-medium text-red">{t('আপনার সদস্যপদ নিষ্ক্রিয় আছে। ক্লাব কার্যালয়ে যোগাযোগ করুন।', 'Your membership is inactive. Please contact the club office.')}</p>}
        {member.verification_status === 'rejected' && <ResubmitForm areas={(areas ?? []).filter((a) => a.is_active)} member={{ area_id: member.area_id, custom_locality: member.custom_locality, full_address: member.full_address }} />}</Panel></div>)
  const now = new Date().toISOString()
  const [photo, fees, events, notices, teams, league, active] = await Promise.all([
    privateUrl(member.photo_url), client.from('member_fee_status').select('*').eq('member_id', member.id).in('status', ['due', 'partial', 'overdue']),
    client.from('events').select('*').gte('starts_at', now).order('starts_at').limit(3), client.from('notices').select('*').order('is_pinned', { ascending: false }).order('published_at', { ascending: false }).limit(4),
    client.from('tournament_players').select('*').eq('member_id', member.id).order('created_at', { ascending: false }).limit(10),
    client.from('bpl_players').select('team_id').eq('member_id', member.id).not('team_id', 'is', null), getActive(),
  ])
  const teamIds = (teams.data ?? []).map((x) => x.team_id).filter(Boolean)
  const next = teamIds.length ? (await client.from('match_list').select('*').or(`team_a_id.in.(${teamIds.join(',')}),team_b_id.in.(${teamIds.join(',')})`).in('status', ['scheduled', 'live']).order('scheduled_at').limit(2)).data ?? [] : []
  const due = (fees.data ?? []).reduce((s, x) => s + Number(x.amount) - Number(x.paid), 0)
  return (
    <>
      <section className="mb-5 grid gap-5 rounded-lg bg-brand-deep p-5 text-white sm:grid-cols-[auto_1fr_auto] sm:items-center sm:p-6">
        <Avatar src={photo} name={f.pick(member, 'full_name')} className="h-28 w-24 rounded-lg text-4xl" />
        <div><h1 className="text-3xl">{f.pick(member, 'full_name')}</h1><p className="tnum mt-1 text-2xl font-bold text-gold">{member.membership_id}</p><p className="mt-1 text-white/85">{label('membershipType', member.membership_type, t)}, {f.pick(area)}, {t('যোগদান', 'joined')} {f.date(member.joined_date)}</p></div>
        <Button asChild variant="gold"><Link href="/portal/card">{t('সদস্য কার্ড নামান', 'Get member card')}</Link></Button>
      </section>
      <MyLive initial={active} teams={[...teamIds, ...(league.data ?? []).map((x) => x.team_id as string)]} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title={t('বকেয়া চাঁদা', 'Fees due')} action={<Link href="/portal/fees" className="font-semibold text-brand hover:underline">{t('সব হিসাব', 'All fees')}</Link>}><p className={`tnum text-4xl font-extrabold ${due ? 'text-red' : 'text-brand'}`}>{f.money(due)}</p><p className="mt-1 text-muted-foreground">{due ? t(`${f.num(fees.data!.length)}টি চাঁদা বাকি আছে। ক্লাব কার্যালয়ে পরিশোধ করে রসিদ নিন।`, `${fees.data!.length} unpaid. Pay at the club office and collect a receipt.`) : t('সব চাঁদা পরিশোধ হয়েছে।', 'Everything is paid.')}</p></Panel>
        <Panel title={t('আমার পরের ম্যাচ', 'My next match')}>{next.length ? <ul className="divide-y">{next.map((m) => <li key={m.id} className="py-2 first:pt-0 last:pb-0"><Link href={`/live/${m.public_slug}`} className="font-semibold hover:text-brand">{f.pick(m, 'a')} {t('বনাম', 'v')} {f.pick(m, 'b')}</Link><p className="text-muted-foreground">{f.dateTime(m.scheduled_at)}{m.venue_bn && `, ${f.pick(m, 'venue')}`}</p></li>)}</ul> : <p className="text-muted-foreground">{t('আপনার কোনো ম্যাচ নির্ধারিত নেই।', 'You have no scheduled matches.')} <Link href="/portal/tournaments" className="font-semibold text-brand hover:underline">{t('টুর্নামেন্টে নাম দিন', 'Join a tournament')}</Link></p>}</Panel>
        <Panel title={t('নোটিশ', 'Notices')} className="[&>div]:py-1">{notices.data?.length ? <NoticeList notices={notices.data} /> : <p className="py-3 text-muted-foreground">{t('নতুন নোটিশ নেই।', 'No notices.')}</p>}</Panel>
        <Panel title={t('সামনের ইভেন্ট', 'Coming up')} action={<Link href="/portal/events" className="font-semibold text-brand hover:underline">{t('উপস্থিতি জানান', 'RSVP')}</Link>}>{events.data?.length ? <ul className="divide-y">{(events.data as Row[]).map((e) => <li key={e.id} className="flex justify-between gap-3 py-2.5 first:pt-0 last:pb-0"><div><p className="font-semibold">{f.pick(e, 'title')}</p><p className="text-muted-foreground">{f.dateTime(e.starts_at)}</p></div><Badge tone={TONE[e.kind]} className="self-start">{label('eventKind', e.kind, t)}</Badge></li>)}</ul> : <p className="text-muted-foreground">{t('সামনে কোনো ইভেন্ট নেই।', 'Nothing scheduled.')}</p>}</Panel>
      </div>
    </>
  )
}
