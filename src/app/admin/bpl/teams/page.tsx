import { NoSeason } from '@/components/bpl/no-season'
import { DeleteTeam, SquadDialog, TeamForm } from '@/components/bpl/player-tools'
import { Badge, Empty, PageHead, Panel, TeamMark } from '@/components/ui/display'
import { loadChoices } from '@/lib/admin-data'
import { getPlayers, getTeams, openBpl } from '@/lib/bpl/data'
import { nameOf } from '@/lib/bpl/text'
import { mediaUrl } from '@/lib/env'

export default async function Teams() {
  const { t, f, season, editable } = await openBpl('/admin/bpl/teams')
  if (!season) return <NoSeason />
  const [teams, players, { members = [] }] = await Promise.all([getTeams(season.id, true), getPlayers(season.id), loadChoices(['members'], f, t)]); const pool = players.filter((p) => !p.team_id && p.availability_status !== 'withdrawn')
  const max = season.settings_json.squad_max ?? 15; const active = teams.filter((x) => !x.deleted_at); const gone = teams.filter((x) => x.deleted_at)
  return (
    <>
      <PageHead title={t('দল', 'Teams')} action={editable && <TeamForm season={season.id} budget={season.settings_json.team_budget ?? 0} members={members} />}>{t(`${f.num(active.length)}টি দল, দলহীন খেলোয়াড় ${f.num(pool.length)} জন।`, `${active.length} teams, ${pool.length} players without a team.`)}</PageHead>
      {active.length ? <div className="grid gap-4 xl:grid-cols-2">{active.map((x) => { const limit = x.max_squad_size ?? max; const squad = players.filter((p) => p.team_id === x.id); const purse = Number(x.purse_budget); const share = purse ? Math.round(((purse - Number(x.remaining_budget)) * 100) / purse) : 0; return (
        <Panel key={x.id}><div className="flex items-start gap-4"><TeamMark name={nameOf(x, f)} short={x.short_name} color={x.color} logo={mediaUrl(x.logo_url)} className="size-14 text-lg" /><div className="min-w-0 flex-1"><h2 className="text-xl">{nameOf(x, f)}</h2><p className="text-muted-foreground">{t('অধিনায়ক', 'Captain')}: {f.pick(squad.find((p) => p.is_captain)) || t('ঠিক হয়নি', 'not decided')}</p><p className="text-muted-foreground">{t('টিম অ্যাডমিন', 'Team admin')}: {members.find((m) => m.value === x.team_admin_id)?.label ?? t('ঠিক হয়নি', 'not decided')}</p></div><p className="text-right"><span className="tnum block text-2xl font-bold">{f.num(squad.length)}/{f.num(limit)}</span><span className="text-[0.95rem] text-muted-foreground">{t('খেলোয়াড়', 'players')}</span></p></div>
          <div className="mt-4"><p className="flex justify-between gap-3"><span className="text-muted-foreground">{t('বাজেট বাকি', 'Budget left')}</span><span className="tnum font-semibold">{f.money(x.remaining_budget)} / {f.money(x.purse_budget)}</span></p><div className="mt-1 h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={t(`${f.num(share)}% খরচ হয়েছে`, `${share}% spent`)}><div className="h-full bg-[var(--bpl-green)]" style={{ width: `${share}%` }} /></div></div>
          {!!squad.length && <p className="mt-3 text-[0.98rem]">{squad.map((p) => f.pick(p)).join(', ')}</p>}
          {editable && <div className="mt-4 flex flex-wrap gap-2"><SquadDialog team={x} squad={squad} pool={pool} max={limit} /><TeamForm team={x} squad={squad} season={season.id} budget={0} members={members} /><DeleteTeam team={x} /></div>}</Panel>) })}</div>
        : <Panel><Empty title={t('এখনো কোনো দল নেই', 'No teams yet')}>{t('দল তৈরি করে অনুমোদিত খেলোয়াড়দের স্কোয়াডে যোগ করুন।', 'Create a team, then add approved players to its squad.')}</Empty></Panel>}
      {!!gone.length && <p className="mt-5 text-muted-foreground">{t('সরানো দল (রেকর্ড আছে)', 'Removed teams (record kept)')}: {gone.map((x) => <Badge key={x.id} className="ml-1">{nameOf(x, f)}</Badge>)}</p>}
    </>
  )
}
