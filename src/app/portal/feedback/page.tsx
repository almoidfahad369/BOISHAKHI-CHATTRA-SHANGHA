import { FeedbackForm } from '@/components/portal/feedback-form'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { requireMember } from '@/lib/portal'
import { db } from '@/lib/supabase/server'

export default async function Feedback() {
  const [{ t, f }, { member }, client] = await Promise.all([getI18n(), requireMember(), db()])
  const { data } = await client.from('feedback').select('*').eq('member_id', member.id).order('created_at', { ascending: false })
  return (
    <><PageHead title={t('অভিযোগ ও পরামর্শ', 'Complaints and suggestions')}>{t('কেবল কার্যনির্বাহী কমিটি আপনার লেখা দেখতে পারবে।', 'Only the executive committee can read what you send.')}</PageHead>
      <div className="grid items-start gap-5 xl:grid-cols-2"><Panel title={t('নতুন লিখুন', 'Write to the committee')}><FeedbackForm /></Panel>
        <Panel title={t('আগের লেখা', 'Your messages')}>{data?.length ? <ul className="divide-y">{data.map((x) => <li key={x.id} className="py-3.5 first:pt-0 last:pb-0"><div className="flex items-start justify-between gap-3"><h3 className="text-lg">{x.subject}</h3><Badge tone={TONE[x.status]}>{label('feedbackStatus', x.status, t)}</Badge></div><p className="text-[0.95rem] text-muted-foreground">{x.tracking_no}, {label('feedbackKind', x.kind, t)}, {f.date(x.created_at)}</p><p className="mt-1 whitespace-pre-line">{x.body}</p>{x.response && <p className="mt-2 rounded-md bg-muted px-4 py-2.5"><strong className="block">{t('কমিটির উত্তর', 'Reply from the committee')}</strong>{x.response}</p>}</li>)}</ul> : <Empty title={t('এখনো কিছু লেখেননি', 'Nothing sent yet')} />}</Panel></div></>
  )
}
