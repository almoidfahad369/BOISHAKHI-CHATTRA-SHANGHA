import { FeedbackReply } from '@/components/admin/feedback-reply'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { TabLinks } from '@/components/ui/tabs'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { db } from '@/lib/supabase/server'

export default async function FeedbackInbox({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requirePage('feedback.manage')
  const [{ t, f }, client, q] = await Promise.all([getI18n(), db(), searchParams]); const done = q.tab === 'done'
  const { data } = await client.from('feedback').select('*').in('status', done ? ['resolved', 'closed'] : ['open', 'in_review']).order('created_at', { ascending: !done }).limit(100)
  const { data: people } = data?.length ? await client.from('members').select('id, full_name_bn, full_name_en, membership_id, mobile').in('id', data.map((x) => x.member_id)) : { data: [] }
  return (
    <>
      <PageHead title={t('অভিযোগ ও পরামর্শ', 'Complaints and suggestions')} />
      <TabLinks label={t('অবস্থা', 'Status')} current={done ? 'done' : 'open'} tabs={[{ key: 'open', href: '/admin/feedback', label: t('চলমান', 'Open') }, { key: 'done', href: '/admin/feedback?tab=done', label: t('নিষ্পন্ন', 'Finished') }]} />
      {data?.length ? <div className="grid gap-4">{data.map((x) => { const p = people?.find((y) => y.id === x.member_id); return (
        <Panel key={x.id} title={x.subject} action={<Badge tone={TONE[x.status]}>{label('feedbackStatus', x.status, t)}</Badge>}>
          <p className="mb-2 text-muted-foreground">{x.tracking_no}, {label('feedbackKind', x.kind, t)}, {f.pick(p, 'full_name')} ({p?.membership_id}, {p?.mobile}), {f.date(x.created_at)}</p>
          <p className="mb-4 max-w-[70ch] whitespace-pre-line">{x.body}</p><FeedbackReply id={x.id} status={x.status} response={x.response ?? ''} />
        </Panel>) })}</div> : <Panel><Empty title={t('এখানে কিছু নেই', 'Nothing here')} /></Panel>}
    </>
  )
}
