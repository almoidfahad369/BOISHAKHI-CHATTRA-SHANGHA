import { RsvpButtons } from '@/components/portal/rsvp-buttons'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { requireMember } from '@/lib/portal'
import { db } from '@/lib/supabase/server'

export default async function PortalEvents() {
  const [{ t, f }, { member }, client] = await Promise.all([getI18n(), requireMember(), db()]); const now = new Date().toISOString()
  const [{ data: next }, { data: past }, { data: rsvps }, { data: marks }] = await Promise.all([client.from('events').select('*').gte('starts_at', now).order('starts_at').limit(30), client.from('events').select('*').lt('starts_at', now).order('starts_at', { ascending: false }).limit(20), client.from('event_rsvps').select('*').eq('member_id', member.id), client.from('attendance_records').select('*').eq('member_id', member.id)])
  return (
    <><PageHead title={t('ইভেন্ট ও সভা', 'Events and meetings')} />
      <div className="grid gap-5"><Panel title={t('সামনে আসছে', 'Coming up')}>{next?.length ? <ul className="divide-y">{next.map((e) => <li key={e.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[1fr_auto] md:items-center"><div><p className="font-semibold text-brand">{f.dateTime(e.starts_at)}</p><h3 className="text-xl">{f.pick(e, 'title')}</h3><p className="text-muted-foreground">{label('eventKind', e.kind, t)}{f.pick(e, 'location') && `, ${f.pick(e, 'location')}`}</p>{f.pick(e, 'body') && <p className="mt-1 max-w-[65ch]">{f.pick(e, 'body')}</p>}</div><RsvpButtons event={e.id} current={rsvps?.find((r) => r.event_id === e.id)?.status ?? null} /></li>)}</ul> : <Empty title={t('সামনে কোনো ইভেন্ট নেই', 'Nothing scheduled')} />}</Panel>
        <Panel title={t('আগের ইভেন্ট', 'Past events')}>{past?.length ? <ul className="divide-y">{past.map((e) => { const m = marks?.find((x) => x.event_id === e.id)?.status; return <li key={e.id} className="py-3 first:pt-0 last:pb-0"><div className="flex items-start justify-between gap-3"><div><h3 className="text-lg">{f.pick(e, 'title')}</h3><p className="text-muted-foreground">{f.date(e.starts_at)}</p></div>{m && <Badge tone={TONE[m]}>{label('attendance', m, t)}</Badge>}</div>{e.minutes && <details className="mt-1"><summary className="font-semibold text-brand">{t('সভার কার্যবিবরণী', 'Meeting minutes')}</summary><p className="mt-1 max-w-[65ch] whitespace-pre-line">{e.minutes}</p></details>}</li> })}</ul> : <p className="text-muted-foreground">{t('আগের কোনো ইভেন্ট নেই।', 'No past events.')}</p>}</Panel></div></>
  )
}
