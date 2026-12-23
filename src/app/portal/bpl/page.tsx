import { BplApplyForm } from '@/components/portal/bpl-apply'
import { MatchLine } from '@/components/bpl/match-line'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { rows } from '@/lib/bpl/data'
import { nameOf } from '@/lib/bpl/text'
import { todayInDhaka } from '@/lib/i18n'
import { getI18n } from '@/lib/i18n-server'
import { TONE, label } from '@/lib/labels'
import { privateUrl } from '@/lib/member-card'
import { requireMember } from '@/lib/portal'
import { db } from '@/lib/supabase/server'

export default async function MyBpl() {
  const [{ t, f }, { member }, client] = await Promise.all([getI18n(), requireMember(), db()])
  const [seasons, applications, players] = await Promise.all([client.from('bpl_seasons').select('*').order('year', { ascending: false }).then(rows), client.from('bpl_applications').select('*').eq('member_id', member.id).order('created_at', { ascending: false }).then(rows), client.from('bpl_players').select('*').eq('member_id', member.id).then(rows)])
  const season = seasons.find((s) => s.is_active); const s = season?.settings_json; const open = !!s?.registration_open && (!s.registration_deadline || s.registration_deadline >= todayInDhaka()); const applied = applications.some((a) => a.season_id === season?.id)
  const teamIds = players.map((p) => p.team_id).filter(Boolean) as string[]; const now = players.find((p) => p.season_id === season?.id)
  const [teams, mine, stats, next, photo] = await Promise.all([
    season ? client.from('bpl_teams').select('*').eq('season_id', season.id).is('deleted_at', null).order('created_at').then(rows) : [], teamIds.length ? client.from('bpl_teams').select('*').in('id', teamIds).then(rows) : [],
    players.length ? client.from('bpl_leaders').select('*').in('player_id', players.map((p) => p.id)).then(rows) : [],
    now?.team_id ? client.from('bpl_match_list').select('*').or(`team_a_id.eq.${now.team_id},team_b_id.eq.${now.team_id}`).in('status', ['scheduled', 'live']).order('match_datetime').limit(4).then(rows) : [], privateUrl(member.photo_url),
  ])
  return (
    <>
      <PageHead title={t('বৈশাখী প্রিমিয়ার লিগ', 'Boishakhi Premier League')}>{season && nameOf(season, f)}</PageHead>
      <div className="grid max-w-4xl gap-5">
        {season && !applied && <Panel title={t('খেলতে আবেদন করুন', 'Apply to play')}>{open ? <><p className="mb-4 text-muted-foreground">{s.registration_deadline ? t(`শেষ তারিখ ${f.date(s.registration_deadline)}। এক সিজনে একবারই আবেদন করা যায়।`, `Closes on ${f.date(s.registration_deadline)}. You can apply once per season.`) : t('এক সিজনে একবারই আবেদন করা যায়।', 'You can apply once per season.')}</p><BplApplyForm teams={teams.map((x) => ({ value: x.id, label: nameOf(x, f) }))} photo={photo} /></> : <Empty title={t('এই সিজনের নিবন্ধন বন্ধ আছে', 'Registration for this season is closed')} />}</Panel>}
        {!season && !applications.length && <Panel><Empty title={t('এখন কোনো BPL সিজন চলছে না', 'No BPL season is running')}>{t('নতুন সিজন শুরু হলে এখান থেকেই আবেদন করতে পারবেন।', 'When the next season opens you can apply here.')}</Empty></Panel>}
        {!!applications.length && <Panel flush title={t('আমার আবেদন', 'My applications')}><ul className="divide-y">{applications.map((a) => { const p = players.find((x) => x.application_id === a.id); const team = mine.find((x) => x.id === p?.team_id); const r = stats.find((x) => x.player_id === p?.id); return (
          <li key={a.id} className="grid gap-1 px-4 py-4 sm:px-5"><p className="flex flex-wrap items-center gap-3"><span className="font-display text-xl font-bold">{nameOf(seasons.find((x) => x.id === a.season_id), f)}</span><Badge tone={TONE[a.status]}>{label('bplApplication', a.status, t)}</Badge></p><p className="text-muted-foreground">{label('bplRole', a.playing_role, t)}, {t('জমা', 'sent')} {f.date(a.created_at)}</p>
            {a.status === 'pending' && <p>{t('BPL অ্যাডমিন আবেদনটি দেখছেন। সিদ্ধান্ত হলে বার্তা পাবেন।', 'A BPL Admin is reviewing it. You will be notified of the decision.')}</p>}{a.status === 'rejected' && <p className="font-medium">{t('কারণ', 'Reason')}: {a.rejection_reason}</p>}
            {p && <p className="font-semibold text-brand">{team ? `${t('দল', 'Team')}: ${nameOf(team, f)}${p.jersey_no !== null ? `, ${t('জার্সি', 'jersey')} ${f.num(p.jersey_no)}` : ''}${p.is_captain ? `, ${t('অধিনায়ক', 'captain')}` : ''}` : t('দল এখনো ঠিক হয়নি', 'Team not decided yet')}</p>}{r && <p className="tnum">{t(`${f.num(r.matches)} ম্যাচ, ${f.num(r.runs)} রান, ${f.num(r.wickets)} উইকেট`, `${r.matches} matches, ${r.runs} runs, ${r.wickets} wickets`)}</p>}</li>) })}</ul></Panel>}
        {!!next.length && <Panel flush title={t('আমার দলের ম্যাচ', 'My team’s matches')}><ul className="divide-y">{next.map((m) => <MatchLine key={m.id} match={m} t={t} f={f} />)}</ul></Panel>}
      </div>
    </>
  )
}
