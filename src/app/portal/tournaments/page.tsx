import Link from 'next/link'
import { JoinButton } from '@/components/portal/join-button'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { requireMember } from '@/lib/portal'
import { db } from '@/lib/supabase/server'

export default async function MyTournaments() {
  const [{ t, f }, { member }, client] = await Promise.all([getI18n(), requireMember(), db()])
  const [{ data: open }, { data: mine }] = await Promise.all([client.from('tournament_list').select('*').eq('status', 'registration').order('start_date'), client.from('tournament_players').select('*').eq('member_id', member.id).order('created_at', { ascending: false })])
  const ids = [...new Set((mine ?? []).map((x) => x.tournament_id as string))]; const teamIds = (mine ?? []).map((x) => x.team_id).filter(Boolean)
  const [{ data: list }, { data: teams }, { data: stats }] = ids.length ? await Promise.all([client.from('tournament_list').select('*').in('id', ids), client.from('teams').select('*').in('id', teamIds.length ? teamIds : ids), client.from('player_stats').select('*').in('tournament_id', ids).eq('member_id', member.id)]) : [{ data: [] }, { data: [] }, { data: [] }]
  return (
    <><PageHead title={t('টুর্নামেন্ট', 'Tournaments')} />
      <div className="grid gap-5"><Panel title={t('নিবন্ধন চলছে', 'Open for registration')}>{open?.length ? <ul className="divide-y">{open.map((x) => { const joined = ids.includes(x.id); return <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"><div><Link href={`/tournaments/${x.id}`} className="font-display text-xl font-bold hover:text-brand">{f.pick(x)}</Link><p className="text-muted-foreground">{f.pick(x, 'sport')}{x.start_date && `, ${f.date(x.start_date)}`}{x.registration_deadline && `, ${t('শেষ সময়', 'closes')} ${f.dateTime(x.registration_deadline)}`}</p></div>{joined ? <Badge tone="green">{t('নাম দেওয়া হয়েছে', 'Registered')}</Badge> : <JoinButton id={x.id} name={f.pick(x)} engine={x.engine} />}</li> })}</ul> : <Empty title={t('এখন নিবন্ধন চলছে না', 'Registration is not open right now')}>{t('নতুন টুর্নামেন্টের নোটিশ এলে এখানে নাম দিতে পারবেন।', 'You can sign up here when a new tournament is announced.')}</Empty>}</Panel>
        <Panel title={t('আমার অংশগ্রহণ', 'My tournaments')}>{mine?.length ? <ul className="divide-y">{mine.map((p) => { const x = list?.find((y) => y.id === p.tournament_id); const team = teams?.find((y) => y.id === p.team_id); const s = stats?.find((y) => y.player_id === p.id); return <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-3.5 first:pt-0 last:pb-0"><div><Link href={`/tournaments/${p.tournament_id}`} className="font-display text-xl font-bold hover:text-brand">{f.pick(x)}</Link><p className="text-muted-foreground">{label('playerRole', p.role, t)}{team && `, ${f.pick(team)}`}{p.sold_price > 0 && `, ${f.money(p.sold_price)}`}</p>{s && x?.engine === 'cricket' && <p className="tnum mt-1 font-semibold">{t(`${f.num(s.runs)} রান, ${f.num(s.wickets)} উইকেট`, `${s.runs} runs, ${s.wickets} wickets`)}</p>}{s && x?.engine === 'football' && s.goals > 0 && <p className="tnum mt-1 font-semibold">{t(`${f.num(s.goals)} গোল`, `${s.goals} goals`)}</p>}</div><Badge tone={TONE[p.status]}>{label('playerStatus', p.status, t)}</Badge></li> })}</ul> : <Empty title={t('আপনি এখনো কোনো টুর্নামেন্টে নাম দেননি', 'You have not joined a tournament yet')} />}</Panel></div></>
  )
}
