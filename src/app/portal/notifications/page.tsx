import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ReadAll } from '@/components/portal/read-all'
import { Empty, PageHead, Panel } from '@/components/ui/display'
import { getAccess } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'

export default async function Notifications() {
  const [{ t, f }, access, client] = await Promise.all([getI18n(), getAccess(), db()]); if (!access) redirect('/login')
  const { data } = await client.from('notifications').select('*').eq('user_id', access.id).order('created_at', { ascending: false }).limit(100)
  return (
    <div className="max-w-3xl"><PageHead title={t('বার্তা', 'Notifications')} action={data?.some((n) => !n.read_at) && <ReadAll />} />
      <Panel>{data?.length ? <ul className="divide-y">{data.map((n) => <li key={n.id} className="flex gap-3 py-3.5 first:pt-0 last:pb-0"><span className={cn('mt-2.5 size-2.5 shrink-0 rounded-full', n.read_at ? 'bg-border' : 'bg-[#d90429]')}>{!n.read_at && <span className="sr-only">{t('নতুন', 'New')}</span>}</span><div><h2 className={cn('text-lg', n.read_at && 'font-medium')}>{n.link ? <Link href={n.link} className="hover:text-brand">{f.pick(n, 'title')}</Link> : f.pick(n, 'title')}</h2><p>{f.pick(n, 'body')}</p><time className="text-[0.95rem] text-muted-foreground" dateTime={n.created_at}>{f.dateTime(n.created_at)}</time></div></li>)}</ul> : <Empty title={t('কোনো বার্তা নেই', 'No notifications')}>{t('আবেদন, নিলাম ও ম্যাচের খবর এখানে আসবে।', 'News about your application, auctions and matches arrives here.')}</Empty>}</Panel></div>
  )
}
