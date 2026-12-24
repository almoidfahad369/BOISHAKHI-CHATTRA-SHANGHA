import Link from 'next/link'
import { redirect } from 'next/navigation'
import { GrowthChart, MoneyChart } from '@/components/admin/charts'
import { BplLiveStatus } from '@/components/live/live-home'
import { MatchCard } from '@/components/sports/match-card'
import { Badge, PageHead, Panel, Stat } from '@/components/ui/display'
import { can, requirePage } from '@/lib/auth'
import { todayInDhaka } from '@/lib/i18n'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { getActive } from '@/lib/live/data'
import { bplSummary } from '@/lib/live/view'
import { db } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'

const none = { data: [] as Row[], count: 0 }
export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const [{ t, f }, access, client, q] = await Promise.all([getI18n(), requirePage(), db(), searchParams])
  // A person whose only staff role is scoring starts on their matches.
  if (!q.denied && access.roles.every((r) => r === 'member' || r === 'match_scorer')) { const { count } = await client.from('bpl_scorers').select('id', { count: 'exact', head: true }).eq('user_id', access.id).eq('is_active', true).neq('match_ids', '{}'); redirect(count ? '/admin/bpl/scoring' : '/admin/scoring') }
  const members = can(access, 'members.view'); const money = can(access, 'finance.manage', 'reports.view'); const month = todayInDhaka().slice(0, 7)
  const [queue, enrolled, growth, finance, fees, matches, tours, events] = await Promise.all([
    members ? client.from('members').select('*').in('verification_status', ['pending', 'area_verified']).order('created_at').limit(6) : none,
    members ? client.from('members').select('id', { count: 'exact', head: true }).eq('verification_status', 'approved').eq('is_active', true) : none,
    members ? client.from('report_member_growth').select('*').order('month') : none, money ? client.from('report_finance_monthly').select('*').order('month') : none,
    money ? client.from('member_fee_status').select('amount, paid').in('status', ['due', 'partial', 'overdue']).limit(5000) : none,
    client.from('match_list').select('*').in('status', ['live', 'scheduled']).order('scheduled_at').limit(20), client.from('tournament_list').select('*').in('status', ['registration', 'auction', 'ongoing']).order('start_date'),
    client.from('events').select('*').gte('starts_at', new Date().toISOString()).order('starts_at').limit(4),
  ])
  const bpl = can(access, 'bpl.manage'); const [active, ahead] = bpl ? await Promise.all([getActive(), client.from('bpl_match_list').select('*').eq('status', 'scheduled').not('team_a_id', 'is', null).not('team_b_id', 'is', null).order('match_datetime', { nullsFirst: false }).limit(1)]) : [[], none]
  const now = (finance.data as Row[]).find((x) => x.month === month); const due = (fees.data as Row[]).reduce((s, x) => s + Number(x.amount) - Number(x.paid), 0)
  const next = [...((matches.data ?? []) as Row[])].sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live')).slice(0, 2)
  return (
    <><PageHead title={t('ড্যাশবোর্ড', 'Dashboard')} />
      {q.denied && <p role="alert" className="mb-4 rounded-md bg-[#ffd166]/40 px-4 py-3 font-medium">{t('ওই পাতাটি আপনার রোলের জন্য নয়। দরকার হলে সুপার অ্যাডমিনকে জানান।', 'That page is not part of your role. Ask the Super Admin if you need it.')}</p>}
      <dl className="mb-5 grid grid-cols-2 gap-x-6 gap-y-5 rounded-lg border bg-card p-5 lg:grid-cols-4">
        {members && <Stat label={t('সক্রিয় সদস্য', 'Active members')} value={f.num(enrolled.count)} />}{money && <Stat label={t('এ মাসের আয়', 'Income this month')} value={f.money(now?.income ?? 0)} note={`${t('ব্যয়', 'Expense')} ${f.money(now?.expense ?? 0)}`} />}{money && <Stat label={t('বকেয়া চাঁদা', 'Unpaid fees')} value={f.money(due)} />}
        <Stat label={t('চলমান টুর্নামেন্ট', 'Current tournaments')} value={f.num(tours.data?.length)} />{!members && <Stat label={t('সামনের ম্যাচ', 'Matches ahead')} value={f.num(matches.data?.length)} />}
      </dl>
      <div className="grid gap-5 xl:grid-cols-2">
        {bpl && <BplLiveStatus initial={active} next={ahead.data?.[0] ? bplSummary(ahead.data[0]) : null} />}
        {can(access, 'members.review', 'members.approve') && <Panel title={t('অনুমোদনের অপেক্ষায়', 'Waiting for approval')} action={<Link href="/admin/applications" className="font-semibold text-brand hover:underline">{t('সব আবেদন', 'Open queue')}</Link>}>{queue.data?.length ? <ul className="divide-y">{(queue.data as Row[]).map((m) => <li key={m.id}><Link href={`/admin/applications?tab=${m.verification_status}&id=${m.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-brand"><span><span className="block font-semibold">{f.pick(m, 'full_name')}</span><span className="text-[0.95rem] text-muted-foreground">{m.application_no}, {f.date(m.created_at)}</span></span><Badge tone={m.needs_strict_review ? 'red' : TONE[m.verification_status]}>{m.needs_strict_review ? t('বিশেষ যাচাই', 'Strict review') : label('memberStatus', m.verification_status, t)}</Badge></Link></li>)}</ul> : <p className="text-muted-foreground">{t('কোনো আবেদন অপেক্ষায় নেই।', 'No applications are waiting.')}</p>}</Panel>}
        {can(access, 'scoring.manage', 'tournaments.manage') && <Panel title={t('লাইভ ও সামনের ম্যাচ', 'Live and next matches')} action={<Link href="/admin/scoring" className="font-semibold text-brand hover:underline">{t('স্কোরিং', 'Scoring')}</Link>}>{next.length ? <div className="stadium grid gap-3 rounded-lg p-3">{next.map((m) => <MatchCard key={m.id} match={m} />)}</div> : <p className="text-muted-foreground">{t('কোনো ম্যাচ নির্ধারিত নেই।', 'No matches scheduled.')}</p>}</Panel>}
        {members && !!growth.data?.length && <Panel title={t('সদস্য বৃদ্ধি', 'Member growth')}><GrowthChart data={(growth.data as Row[]).slice(-24)} /></Panel>}
        {money && !!finance.data?.length && <Panel title={t('মাসিক আয়-ব্যয়', 'Monthly income and expense')}><MoneyChart data={(finance.data as Row[]).slice(-12)} /></Panel>}
        <Panel title={t('সামনের ইভেন্ট', 'Coming up')}>{events.data?.length ? <ul className="divide-y">{events.data.map((e) => <li key={e.id} className="py-2.5 first:pt-0 last:pb-0"><p className="font-semibold">{f.pick(e, 'title')}</p><p className="text-muted-foreground">{f.dateTime(e.starts_at)}, {f.pick(e, 'location')}</p></li>)}</ul> : <p className="text-muted-foreground">{t('সামনে কোনো ইভেন্ট নেই।', 'Nothing scheduled.')}</p>}</Panel>
      </div></>
  )
}
