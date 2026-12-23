import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Badge, Empty, PageHead, Panel, Table } from '@/components/ui/display'
import { TabLinks } from '@/components/ui/tabs'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { resultText, teamName } from '@/lib/match'
import { db } from '@/lib/supabase/server'

export default async function Scoring({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requirePage('scoring.manage')
  const [{ t, f }, client, q] = await Promise.all([getI18n(), db(), searchParams]); const done = q.tab === 'done'
  const { data } = await client.from('match_list').select('*').in('status', done ? ['completed', 'abandoned'] : ['live', 'scheduled']).order(done ? 'completed_at' : 'scheduled_at', { ascending: !done, nullsFirst: false }).limit(60)
  const rows = done ? data : [...(data ?? [])].sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live'))
  return (
    <>
      <PageHead title={t('লাইভ স্কোরিং', 'Live scoring')} />
      <TabLinks label={t('ম্যাচ', 'Matches')} current={done ? 'done' : 'next'} tabs={[{ key: 'next', href: '/admin/scoring', label: t('লাইভ ও নির্ধারিত', 'Live and scheduled') }, { key: 'done', href: '/admin/scoring?tab=done', label: t('শেষ হয়েছে', 'Finished') }]} />
      <Panel flush>{rows?.length ? <Table caption={t('ম্যাচ', 'Matches')} head={[t('ম্যাচ', 'Match'), t('সময়', 'Time'), t('অবস্থা', 'Status'), '']}>{rows.map((m) => (
        <tr key={m.id}><td className="min-w-60"><span className="font-semibold">{teamName(m, 'a', f, t)} {t('বনাম', 'v')} {teamName(m, 'b', f, t)}</span><span className="block text-[0.95rem] text-muted-foreground">{done ? resultText(m, f, t) : f.pick(m, 'tournament')}</span></td><td className="whitespace-nowrap">{f.dateTime(m.scheduled_at)}</td><td><Badge tone={TONE[m.status]}>{label('matchStatus', m.status, t)}</Badge></td>
          <td className="text-right"><Button asChild size="sm" variant={m.status === 'live' ? 'primary' : 'outline'}><Link href={`/admin/scoring/${m.id}`}>{m.status === 'scheduled' ? t('শুরু করুন', 'Start') : m.status === 'live' ? t('স্কোর দিন', 'Score') : t('দেখুন', 'Open')}</Link></Button></td></tr>))}</Table> : <Empty title={t('কোনো ম্যাচ নেই', 'No matches')} />}</Panel>
    </>
  )
}
