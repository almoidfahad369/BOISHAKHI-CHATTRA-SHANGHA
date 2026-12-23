import Link from 'next/link'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { label } from '@/lib/labels'
import { db } from '@/lib/supabase/server'

export default async function Attendance() {
  await requirePage('attendance.manage')
  const [{ t, f }, client] = await Promise.all([getI18n(), db()])
  const { data } = await client.from('events').select('*').lte('starts_at', new Date(new Date().getTime() + 7 * 86_400_000).toISOString()).order('starts_at', { ascending: false }).limit(60)
  const { data: marks } = data?.length ? await client.from('attendance_records').select('event_id, status').in('event_id', data.map((e) => e.id)).limit(10_000) : { data: [] }
  return (
    <>
      <PageHead title={t('উপস্থিতি', 'Attendance')}>{t('সভা বা ইভেন্ট বাছাই করে উপস্থিতি নিন।', 'Choose a meeting or event to take attendance.')}</PageHead>
      <Panel flush>{data?.length ? <ul className="divide-y">{data.map((e) => {
        const m = marks?.filter((x) => x.event_id === e.id) ?? []; const here = m.filter((x) => ['present', 'late'].includes(x.status)).length
        return <li key={e.id}><Link href={`/admin/attendance/${e.id}`} className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-muted"><span><span className="block font-semibold">{f.pick(e, 'title')}</span><span className="text-[0.95rem] text-muted-foreground">{f.dateTime(e.starts_at)}, {label('eventKind', e.kind, t)}</span></span>{m.length ? <Badge tone="green">{t(`${f.num(here)} / ${f.num(m.length)} উপস্থিত`, `${here} of ${m.length} present`)}</Badge> : <Badge>{t('নেওয়া হয়নি', 'Not taken')}</Badge>}</Link></li>
      })}</ul> : <Empty title={t('কোনো ইভেন্ট নেই', 'No events')}>{t('আগে ইভেন্ট বা সভা যোগ করুন।', 'Add an event or meeting first.')}</Empty>}</Panel>
    </>
  )
}
