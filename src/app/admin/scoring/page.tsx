import Link from 'next/link'
import { LiveRefresh } from '@/components/live-refresh'
import { AssignScorer } from '@/components/live/admin-tools'
import { Button } from '@/components/ui/button'
import { Badge, Empty, PageHead, Panel, Table } from '@/components/ui/display'
import { TabLinks } from '@/components/ui/tabs'
import { can, requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { getOwnMatches, getScorerChoices } from '@/lib/live/scorer'
import { resultText, teamName } from '@/lib/match'
import { db } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'

export default async function Scoring({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const access = await requirePage('scoring.manage', 'matches.score'); const all = can(access, 'scoring.manage'); const assigns = can(access, 'tournaments.manage')
  const [{ t, f }, client, q, own] = await Promise.all([getI18n(), db(), searchParams, getOwnMatches(access)]); const done = q.tab === 'done'; const over = (m: Row) => m.status === 'completed' || m.status === 'abandoned'
  const list = !all ? own.filter((m) => over(m) === done) : done ? ((await client.from('match_list').select('*').in('status', ['completed', 'abandoned']).order('completed_at', { ascending: false, nullsFirst: false }).limit(60)).data ?? []) as Row[] : own
  const rows = done ? list : [...list].sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live'))
  const [scorers, { data: duty }] = assigns && !done && rows.length ? await Promise.all([getScorerChoices(), client.from('match_scorers').select('*').in('match_id', rows.map((m) => m.id))]) : [[], { data: [] }]
  return (
    <>
      <LiveRefresh tables={['matches']} />
      <PageHead title={t('লাইভ স্কোরিং', 'Live scoring')}>{all ? t('সাধারণ টুর্নামেন্টের সব ম্যাচ। BPL-এর স্কোরিং আলাদা মেনুতে।', 'Every match of the general tournaments. BPL scoring has its own menu.') : t('আপনার দায়িত্বের ম্যাচ। ইন্টারনেট চলে গেলেও স্কোর দেওয়া যায়, সংযোগ ফিরলে নিজে থেকে পাঠানো হয়।', 'Your assigned matches. You can keep scoring without a connection; entries are sent when it returns.')}</PageHead>
      <TabLinks label={t('ম্যাচ', 'Matches')} current={done ? 'done' : 'next'} tabs={[{ key: 'next', href: '/admin/scoring', label: t('লাইভ ও নির্ধারিত', 'Live and scheduled') }, { key: 'done', href: '/admin/scoring?tab=done', label: t('শেষ হয়েছে', 'Finished') }]} />
      <Panel flush>{rows.length ? <Table caption={t('ম্যাচ', 'Matches')} head={[t('ম্যাচ', 'Match'), t('সময়', 'Time'), t('অবস্থা', 'Status'), ...(assigns && !done ? [t('স্কোরার', 'Scorer')] : []), '']}>{rows.map((m) => { const now = duty?.find((d) => d.match_id === m.id && d.level === 'primary'); return (
        <tr key={m.id}><td className="min-w-60"><span className="font-semibold">{teamName(m, 'a', f, t)} {t('বনাম', 'v')} {teamName(m, 'b', f, t)}</span><span className="block text-[0.95rem] text-muted-foreground">{done ? resultText(m, f, t) : f.pick(m, 'tournament')}</span></td><td className="whitespace-nowrap">{f.dateTime(m.scheduled_at)}</td><td><Badge tone={TONE[m.status]}>{label('matchStatus', m.status, t)}</Badge></td>
          {assigns && !done && <td><AssignScorer id={m.id} scorers={scorers} now={now ? { user: now.user_id, level: now.level } : null} /></td>}
          <td className="text-right"><Button asChild size="sm" variant={m.status === 'live' && m.permission_level !== 'read_only' ? 'primary' : 'outline'}><Link href={`/admin/scoring/${m.id}`}>{m.permission_level === 'read_only' || done ? t('দেখুন', 'Open') : m.status === 'scheduled' ? t('শুরু করুন', 'Start') : t('স্কোর দিন', 'Score')}</Link></Button></td></tr>) })}</Table>
        : <Empty title={all ? t('কোনো ম্যাচ নেই', 'No matches') : t('আপনাকে এখনো কোনো ম্যাচের দায়িত্ব দেওয়া হয়নি', 'No match has been assigned to you yet')} />}</Panel>
    </>
  )
}
