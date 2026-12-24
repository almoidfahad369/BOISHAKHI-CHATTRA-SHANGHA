import { ReviewChange } from '@/components/live/team-requests'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { requirePage } from '@/lib/auth'
import { rows } from '@/lib/bpl/data'
import { nameOf } from '@/lib/bpl/text'
import { getI18n } from '@/lib/i18n-server'
import { changeText, namedPlayers } from '@/lib/live/teams'
import { db } from '@/lib/supabase/server'

export default async function TeamRequests() {
  await requirePage('bpl.manage', 'tournaments.manage'); const [{ t, f }, client] = await Promise.all([getI18n(), db()])
  const list = await client.from('team_change_requests').select('*').order('created_at', { ascending: false }).limit(60).then(rows)
  const ids = (key: string) => [...new Set(list.map((r) => r[key]).filter(Boolean))] as string[]; const [bpl, other] = [ids('bpl_team_id'), ids('team_id')]
  const [a, b, players] = await Promise.all([bpl.length ? client.from('bpl_teams').select('*').in('id', bpl).then(rows) : [], other.length ? client.from('teams').select('*').in('id', other).then(rows) : [], namedPlayers(list)])
  const name = (r: (typeof list)[number]) => (r.bpl_team_id ? nameOf(a.find((x) => x.id === r.bpl_team_id), f) : f.pick(b.find((x) => x.id === r.team_id))); const open = list.filter((r) => r.status === 'pending'); const done = list.filter((r) => r.status !== 'pending')
  const body = (r: (typeof list)[number]) => <><p className="flex flex-wrap items-center gap-2"><span className="font-display text-xl font-bold">{name(r)}</span><Badge>{r.bpl_team_id ? 'BPL' : t('টুর্নামেন্ট', 'Tournament')}</Badge>{r.status !== 'pending' && <Badge tone={r.status === 'approved' ? 'green' : 'red'}>{r.status === 'approved' ? t('অনুমোদিত', 'Approved') : t('ফেরত', 'Turned down')}</Badge>}</p>{changeText(r, players, f, t).map((x) => <p key={x} className="font-semibold">{x}</p>)}{r.note && <p>{r.note}</p>}<p className="text-muted-foreground">{f.dateTime(r.created_at)}{r.review_note && ` · ${r.review_note}`}</p></>
  return (
    <>
      <PageHead title={t('দলের প্রস্তাব', 'Team proposals')}>{t('টিম অ্যাডমিনরা এখানে পরিবর্তনের প্রস্তাব পাঠান। আপনি অনুমোদন দিলে তবেই দল বদলায়।', 'Team Admins send their proposals here. A team changes only after you approve.')}</PageHead>
      <Panel flush title={t('সিদ্ধান্ত বাকি', 'Waiting for a decision')}>{open.length ? <ul className="divide-y">{open.map((r) => <li key={r.id} className="grid gap-2 px-4 py-4 sm:px-5">{body(r)}<ReviewChange id={r.id} /></li>)}</ul> : <Empty title={t('কোনো প্রস্তাব অপেক্ষায় নেই', 'No proposals are waiting')} />}</Panel>
      {!!done.length && <Panel flush className="mt-5" title={t('আগের প্রস্তাব', 'Earlier proposals')}><ul className="divide-y">{done.map((r) => <li key={r.id} className="grid gap-1 px-4 py-4 sm:px-5">{body(r)}</li>)}</ul></Panel>}
    </>
  )
}
