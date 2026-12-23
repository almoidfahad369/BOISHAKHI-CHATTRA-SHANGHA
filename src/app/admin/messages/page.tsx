import { SendQueued } from '@/components/admin/send-queued'
import { Badge, Empty, PageHead, Panel, Table } from '@/components/ui/display'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { TONE } from '@/lib/labels'
import { channelStatus } from '@/lib/notify'
import { db } from '@/lib/supabase/server'

export default async function Messages() {
  await requirePage('notifications.view')
  const [{ t, f }, client] = await Promise.all([getI18n(), db()])
  const { data } = await client.from('notification_outbox').select('*').order('created_at', { ascending: false }).limit(100)
  const on = channelStatus(); const queued = data?.some((x) => x.status === 'queued')
  const names: Record<string, string> = { queued: t('অপেক্ষমাণ', 'Queued'), sending: t('পাঠানো হচ্ছে', 'Sending'), sent: t('পাঠানো হয়েছে', 'Sent'), failed: t('ব্যর্থ', 'Failed') }
  const missing = !on.sms && !on.email ? t('এসএমএস ও ইমেইল সেবা এখনো যুক্ত হয়নি।', 'SMS and email are not connected yet.') : !on.sms ? t('এসএমএস সেবা এখনো যুক্ত হয়নি।', 'SMS is not connected yet.') : !on.email ? t('ইমেইল সেবা এখনো যুক্ত হয়নি।', 'Email is not connected yet.') : ''
  return (
    <>
      <PageHead title={t('এসএমএস ও ইমেইল', 'SMS and email')} action={queued && (on.email || on.sms) && <SendQueued />} />
      {missing && <p className="mb-5 rounded-md bg-[#ffd166]/40 px-4 py-3">{missing} {t('বার্তা জমা থাকছে, সেবা যুক্ত করলে পাঠানো হবে। সদস্যরা পোর্টালে সব বার্তা দেখতে পাচ্ছেন।', 'Messages wait here until it is. Members still see everything in the portal.')}</p>}
      <Panel flush>{data?.length ? <Table caption={t('বার্তা', 'Messages')} head={[t('সময়', 'Time'), t('প্রাপক', 'To'), t('বার্তা', 'Message'), t('অবস্থা', 'Status')]}>{data.map((x) => <tr key={x.id}><td className="whitespace-nowrap">{f.dateTime(x.created_at)}</td><td className="whitespace-nowrap">{x.channel === 'sms' ? 'SMS' : t('ইমেইল', 'Email')}<span className="block text-[0.95rem] text-muted-foreground">{x.recipient}</span></td><td className="min-w-64">{x.body}{x.last_error && <span className="block text-[0.95rem] text-red">{x.last_error}</span>}</td><td><Badge tone={TONE[x.status]}>{names[x.status]}</Badge></td></tr>)}</Table> : <Empty title={t('কোনো বার্তা নেই', 'No messages')} />}</Panel>
    </>
  )
}
