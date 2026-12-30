import { SearchForm } from '@/components/admin/search-form'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { Input, Select } from '@/components/ui/form'
import { Pager } from '@/components/ui/pager'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'

const SIZE = 40
const HIDE = ['updated_at', 'card_token', 'password', 'encrypted_password', 'confirmPassword']
const TABLES: [string, string, string][] = [['members', 'সদস্য', 'Members'], ['users', 'অ্যাকাউন্ট', 'Accounts'], ['member_change_requests', 'তথ্য পরিবর্তন', 'Profile changes'], ['areas', 'এলাকা', 'Areas'], ['user_roles', 'রোল', 'Roles'], ['finance_transactions', 'লেনদেন', 'Transactions'], ['member_fees', 'চাঁদা', 'Fees'], ['fee_plans', 'চাঁদার ধরন', 'Fee plans'], ['sponsors', 'স্পনসর', 'Sponsors'], ['tournaments', 'টুর্নামেন্ট', 'Tournaments'], ['teams', 'দল', 'Teams'], ['tournament_players', 'খেলোয়াড়', 'Players'], ['matches', 'ম্যাচ', 'Matches'], ['tournament_results', 'ফলাফল', 'Results'], ['venues', 'ভেন্যু', 'Venues'], ['bpl_seasons', 'BPL সিজন', 'BPL seasons'], ['bpl_applications', 'BPL আবেদন', 'BPL applications'], ['bpl_players', 'BPL খেলোয়াড়', 'BPL players'], ['bpl_teams', 'BPL দল', 'BPL teams'], ['bpl_tournaments', 'BPL টুর্নামেন্ট', 'BPL tournaments'], ['bpl_matches', 'BPL ম্যাচ', 'BPL matches'], ['bpl_innings', 'BPL ইনিংস', 'BPL innings'], ['bpl_balls', 'BPL বল সংশোধন', 'BPL ball corrections'], ['bpl_points_table', 'BPL পয়েন্ট', 'BPL points'], ['bpl_awards', 'BPL পুরস্কার', 'BPL awards'], ['bpl_scorers', 'BPL স্কোরার', 'BPL scorers'], ['bpl_settings', 'BPL সেটিংস', 'BPL settings'], ['notices', 'নোটিশ', 'Notices'], ['news', 'সংবাদ', 'News'], ['gallery_items', 'গ্যালারি', 'Gallery'], ['events', 'ইভেন্ট', 'Events'], ['committee_assignments', 'কমিটি', 'Committee'], ['committee_terms', 'কমিটির মেয়াদ', 'Terms'], ['committee_positions', 'পদ', 'Positions'], ['club_profile', 'ক্লাব পরিচিতি', 'Club profile'], ['feedback', 'অভিযোগ', 'Feedback']]

const changedKeys = (x: Row) => [...new Set([...Object.keys(x.old_data ?? {}), ...Object.keys(x.new_data ?? {})])].filter((k) => !HIDE.includes(k) && JSON.stringify(x.old_data?.[k]) !== JSON.stringify(x.new_data?.[k]))
const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v))
const subject = (x: Row) => { const d = x.new_data ?? x.old_data ?? {}; return d.target_name ?? d.full_name_bn ?? d.name_bn ?? d.title_bn ?? d.receipt_no ?? d.subject ?? d.name ?? '' }

export default async function Audit({ searchParams }: { searchParams: Promise<{ table?: string; q?: string; from?: string; page?: string }> }) {
  await requirePage('audit.view')
  const [{ t, f }, client, q] = await Promise.all([getI18n(), db(), searchParams]); const page = Math.max(1, Number(q.page) || 1); const term = (q.q ?? '').replace(/[%,()*\\"]/g, ' ').trim()
  let query = client.from('audit_logs').select('*', { count: 'exact' })
  if (TABLES.some((x) => x[0] === q.table)) query = query.eq('table_name', q.table!)
  if (/^\d{4}-\d\d-\d\d$/.test(q.from ?? '')) query = query.gte('created_at', `${q.from}T00:00:00+06:00`)
  if (term) {
    const { data: who } = await client.from('users').select('id').or(`full_name.ilike.%${term}%,email.ilike.%${term}%`).limit(50)
    query = who?.length ? query.in('user_id', who.map((x) => x.id)) : query.eq('id', -1)
  }
  const { data, count } = await query.order('id', { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1)
  const ids = [...new Set((data ?? []).map((x) => x.user_id).filter(Boolean))]
  const { data: users } = ids.length ? await client.from('users').select('id, full_name').in('id', ids) : { data: [] }
  const act: Record<string, [string, 'green' | 'gold' | 'red']> = { insert: [t('যোগ', 'Added'), 'green'], update: [t('পরিবর্তন', 'Changed'), 'gold'], delete: [t('মুছে ফেলা', 'Deleted'), 'red'], password_reset: [t('পাসওয়ার্ড রিসেট', 'Password reset'), 'red'], password_changed: [t('পাসওয়ার্ড পরিবর্তন', 'Password changed'), 'gold'] }
  const base = `/admin/audit?${new URLSearchParams(Object.entries({ q: q.q, table: q.table, from: q.from }).filter((x): x is [string, string] => !!x[1]))}`
  return (
    <>
      <PageHead title={t('অডিট লগ', 'Audit log')}>{t('কে, কখন, কী বদলেছেন। এই তালিকা কেউ সম্পাদনা বা মুছতে পারে না।', 'Who changed what, and when. Nobody can edit or delete this list.')}</PageHead>
      <SearchForm q={q.q} placeholder={t('অ্যাডমিনের নাম', 'Admin name')}><Select name="table" defaultValue={q.table ?? ''} aria-label={t('বিষয়', 'Section')} className="w-44"><option value="">{t('সব বিষয়', 'All sections')}</option>{TABLES.map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select><Input type="date" name="from" defaultValue={q.from} aria-label={t('এই তারিখ থেকে', 'From date')} className="w-44" /></SearchForm>
      <Panel flush>{data?.length ? <ul className="divide-y">{data.map((x) => { const name = TABLES.find((y) => y[0] === x.table_name); return (
        <li key={x.id}><details>
          <summary className="flex list-none flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 hover:bg-muted [&::-webkit-details-marker]:hidden"><Badge tone={act[x.action]?.[1]}>{act[x.action]?.[0] ?? x.action}</Badge><span className="font-semibold">{name ? t(name[1], name[2]) : x.table_name}{subject(x) && `: ${subject(x)}`}</span><span className="text-[0.95rem] text-muted-foreground sm:ml-auto">{users?.find((u) => u.id === x.user_id)?.full_name ?? t('সিস্টেম', 'System')}, {f.dateTime(x.created_at)}</span></summary>
          <dl className="bg-muted px-5 py-3">{changedKeys(x).map((k) => <div key={k} className="grid gap-1 border-t py-1.5 first:border-0 md:grid-cols-[12rem_1fr_1fr]"><dt className="text-muted-foreground">{k}</dt>{x.action !== 'insert' && <dd className="min-w-0 break-words text-[#b00321]">{show(x.old_data?.[k])}</dd>}{x.action !== 'delete' && <dd className="min-w-0 break-words text-[#0a5a26]">{show(x.new_data?.[k])}</dd>}</div>)}</dl>
        </details></li>) })}</ul> : <Empty title={t('কোনো রেকর্ড মেলেনি', 'No records match')} />}</Panel>
      <Pager page={page} size={SIZE} total={count ?? 0} base={base} />
    </>
  )
}
