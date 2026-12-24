import { ProposeChange } from '@/components/live/team-requests'
import { Badge, Empty, PageHead, Panel, TeamMark } from '@/components/ui/display'
import { rows } from '@/lib/bpl/data'
import { mediaUrl } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'
import { label } from '@/lib/labels'
import { changeText, namedPlayers } from '@/lib/live/teams'
import { requireMember } from '@/lib/portal'
import { db } from '@/lib/supabase/server'
import type { Row } from '@/lib/utils'

/** The teams this member is Team Admin of. They see everything and propose; tournament staff decide. */
export default async function MyTeam() {
  const [{ t, f }, { member, access }, client] = await Promise.all([getI18n(), requireMember(), db()])
  const [bpl, other, requests] = await Promise.all([client.from('bpl_teams').select('*').eq('team_admin_id', member.id).is('deleted_at', null).order('created_at', { ascending: false }).then(rows), client.from('teams').select('*').eq('team_admin_id', member.id).order('created_at', { ascending: false }).then(rows), client.from('team_change_requests').select('*').eq('requested_by', access.id).order('created_at', { ascending: false }).limit(20).then(rows)])
  const [seasons, tournaments, a, b, named] = await Promise.all([
    client.from('bpl_seasons').select('id, name, name_en, archived_at').in('id', bpl.map((x) => x.season_id)).then(rows), client.from('tournaments').select('id, name_bn, name_en, status').in('id', other.map((x) => x.tournament_id)).then(rows),
    client.from('bpl_players').select('*').in('team_id', bpl.map((x) => x.id)).order('name_bn').then(rows), client.from('tournament_players').select('*').in('team_id', other.map((x) => x.id)).order('name_bn').then(rows), namedPlayers(requests),
  ])
  const teams: Row[] = [...bpl.map((x): Row => { const s = seasons.find((y) => y.id === x.season_id); return { ...x, scope: 'bpl', name_bn: x.name, of: f.pick({ name_bn: s?.name, name_en: s?.name_en }), over: !!s?.archived_at, squad: a.filter((p) => p.team_id === x.id) } }), ...other.map((x): Row => { const s = tournaments.find((y) => y.id === x.tournament_id); return { ...x, scope: 'tournament', of: f.pick(s), over: s?.status === 'completed', squad: b.filter((p) => p.team_id === x.id) } })]
  return (
    <>
      <PageHead title={t('আমার দল', 'My team')}>{t('আপনি টিম অ্যাডমিন। কিছু বদলাতে প্রস্তাব পাঠান, টুর্নামেন্ট অ্যাডমিন সিদ্ধান্ত দেবেন।', 'You are the Team Admin. Send a proposal to change something and a tournament admin will decide.')}</PageHead>
      <div className="grid max-w-4xl gap-5">
        {!teams.length && <Panel><Empty title={t('আপনি কোনো দলের অ্যাডমিন নন', 'You are not a Team Admin')} /></Panel>}
        {teams.map((x) => { const mine = requests.filter((r) => (r.bpl_team_id ?? r.team_id) === x.id); const waiting = mine.some((r) => r.status === 'pending'); return (
          <Panel key={x.id}><div className="flex flex-wrap items-center gap-4"><TeamMark name={f.pick(x)} short={x.short_name} color={x.color} logo={mediaUrl(x.logo_url)} className="size-14 text-lg" /><div className="min-w-44 flex-1"><h2 className="text-2xl">{f.pick(x)}</h2><p className="text-muted-foreground">{x.of}, {t(`${f.num(x.squad.length)} জন খেলোয়াড়`, `${x.squad.length} players`)}</p></div>
            {!x.over && (waiting ? <Badge tone="gold">{t('প্রস্তাব বিবেচনাধীন', 'Proposal under review')}</Badge> : <ProposeChange scope={x.scope} team={x.id} name={f.pick(x)} short={x.short_name ?? ''} color={x.color} captain={x.captain_player_id} squad={x.squad.map((p: Row) => ({ value: p.id, label: f.pick(p) }))} />)}</div>
            {x.squad.length ? <ul className="mt-4 grid gap-x-8 border-t sm:grid-cols-2">{x.squad.map((p: Row) => <li key={p.id} className="flex items-center gap-2 border-b py-2.5"><span className="min-w-0 flex-1 truncate font-semibold">{f.pick(p)}</span>{p.id === x.captain_player_id && <Badge tone="gold">{t('অধিনায়ক', 'Captain')}</Badge>}<span className="text-muted-foreground">{label('playerRole', p.playing_role ?? p.role, t)}</span></li>)}</ul> : <p className="mt-4 text-muted-foreground">{t('এখনো কোনো খেলোয়াড় দলে আসেননি।', 'No players have joined the team yet.')}</p>}
            {!!mine.length && <div className="mt-5"><h3 className="text-lg">{t('আমার প্রস্তাব', 'My proposals')}</h3><ul className="divide-y">{mine.map((r) => <li key={r.id} className="py-2.5"><p className="flex flex-wrap items-center gap-2"><Badge tone={r.status === 'approved' ? 'green' : r.status === 'rejected' ? 'red' : 'gold'}>{r.status === 'approved' ? t('অনুমোদিত', 'Approved') : r.status === 'rejected' ? t('ফেরত', 'Turned down') : t('বিবেচনাধীন', 'Under review')}</Badge>{[...changeText(r, named, f, t), r.note].filter(Boolean).join(' · ')}</p>{r.review_note && <p className="text-muted-foreground">{r.review_note}</p>}</li>)}</ul></div>}</Panel>) })}
      </div>
    </>
  )
}
