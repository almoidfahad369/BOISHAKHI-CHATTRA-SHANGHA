import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AttendanceForm } from '@/components/admin/attendance-form'
import { PageHead } from '@/components/ui/display'
import { loadChoices } from '@/lib/admin-data'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'

export default async function TakeAttendance({ params }: { params: Promise<{ id: string }> }) {
  await requirePage('attendance.manage')
  const [{ t, f }, client, { id }] = await Promise.all([getI18n(), db(), params])
  const { data: e } = await client.from('events').select('*').eq('id', id).maybeSingle()
  if (!e) notFound()
  const [{ data: marks }, { data: rsvps }, { members = [] }] = await Promise.all([client.from('attendance_records').select('*').eq('event_id', id), client.from('event_rsvps').select('*').eq('event_id', id), loadChoices(['members'], f, t)])
  let people = members
  if (e.audience === 'committee') {
    const { data: term } = await client.from('committee_terms').select('id').eq('is_current', true).maybeSingle()
    const { data: seats } = term ? await client.from('committee_directory').select('member_id').eq('term_id', term.id).eq('committee_id', e.committee_id) : { data: [] }
    const ids = new Set([...(seats ?? []).map((s) => s.member_id), ...(marks ?? []).map((m) => m.member_id)])
    people = members.filter((m) => ids.has(m.value))
  }
  const going = (rsvps ?? []).filter((r) => r.status === 'going').map((r) => r.member_id as string)
  return (
    <>
      <Link href="/admin/attendance" className="font-semibold text-brand hover:underline">{t('সব ইভেন্ট', 'All events')}</Link>
      <PageHead title={f.pick(e, 'title')}>{f.dateTime(e.starts_at)}, {t(`${f.num(going.length)} জন আসবেন বলেছেন`, `${going.length} said they are coming`)}</PageHead>
      <AttendanceForm event={id} people={people} saved={Object.fromEntries((marks ?? []).map((m) => [m.member_id, m.status]))} going={going} />
    </>
  )
}
