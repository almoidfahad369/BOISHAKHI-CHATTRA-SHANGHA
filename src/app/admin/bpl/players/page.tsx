import { SearchForm } from '@/components/admin/search-form'
import { NoSeason } from '@/components/bpl/no-season'
import { AddPlayer, PlayerForm, RemovePlayer } from '@/components/bpl/player-tools'
import { Button } from '@/components/ui/button'
import { Badge, Empty, PageHead, Panel, Table } from '@/components/ui/display'
import { Select } from '@/components/ui/form'
import { loadChoices } from '@/lib/admin-data'
import { getPlayers, getTeams, openBpl } from '@/lib/bpl/data'
import { nameOf } from '@/lib/bpl/text'
import { OPTIONS, TONE, label, type Option } from '@/lib/labels'

export default async function Players({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { t, f, season, editable } = await openBpl('/admin/bpl/players'); const q = await searchParams
  if (!season) return <NoSeason />
  const [all, teams, { members = [] }] = await Promise.all([getPlayers(season.id), getTeams(season.id, true), loadChoices(editable ? ['members'] : [], f, t)]); const term = (q.q ?? '').trim().toLowerCase(); const free = all.filter((p) => !p.team_id).length
  const list = all.filter((p) => (!term || `${p.name_bn} ${p.name_en}`.toLowerCase().includes(term)) && (!q.role || p.playing_role === q.role) && (!q.team || (q.team === 'none' ? !p.team_id : p.team_id === q.team)))
  const choices = teams.filter((x) => !x.deleted_at).map((x) => ({ value: x.id as string, label: nameOf(x, f) }))
  return (
    <>
      <PageHead title={t('খেলোয়াড়', 'Players')} action={<div className="flex flex-wrap gap-2">{editable && <AddPlayer season={season.id} members={members.filter((m) => !all.some((p) => p.member_id === m.value))} teams={choices} />}{[['csv', 'CSV'], ['xlsx', 'Excel'], ['pdf', 'PDF']].map(([k, x]) => <Button key={k} asChild size="sm" variant="outline"><a href={`/api/admin/bpl/export/players?season=${season.id}&format=${k}`}>{x}</a></Button>)}</div>}>{t(`অনুমোদিত খেলোয়াড় ${f.num(all.length)} জন, দলহীন ${f.num(free)} জন।`, `${all.length} approved players, ${free} without a team.`)}</PageHead>
      <SearchForm q={q.q} placeholder={t('খেলোয়াড়ের নাম', 'Player name')}><Select name="team" defaultValue={q.team ?? ''} aria-label={t('দল', 'Team')} className="w-44"><option value="">{t('সব দল', 'All teams')}</option><option value="none">{t('দলহীন', 'No team')}</option>{choices.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</Select><Select name="role" defaultValue={q.role ?? ''} aria-label={t('ভূমিকা', 'Role')} className="w-40"><option value="">{t('সব ভূমিকা', 'All roles')}</option>{(OPTIONS.bplRole as Option[]).map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select></SearchForm>
      <Panel flush>{list.length ? <Table caption={t('খেলোয়াড়', 'Players')} head={[t('নাম', 'Name'), t('ভূমিকা', 'Role'), t('দল', 'Team'), t('জার্সি', 'Jersey'), t('মূল্য', 'Price'), t('অবস্থা', 'Availability'), '']}>{list.map((p) => (
        <tr key={p.id}><td className="min-w-44 font-semibold">{f.pick(p)}{p.is_captain && <Badge tone="gold" className="ml-2">{t('অধিনায়ক', 'Captain')}</Badge>}</td><td className="whitespace-nowrap">{label('bplRole', p.playing_role, t)}{p.is_wicketkeeper && p.playing_role !== 'wicket_keeper' && t(', উইকেটরক্ষক', ', keeper')}</td><td className="whitespace-nowrap">{nameOf(teams.find((x) => x.id === p.team_id), f) || <span className="text-muted-foreground">{t('দলহীন', 'No team')}</span>}</td><td className="tnum">{p.jersey_no === null ? '—' : f.num(p.jersey_no)}</td><td className="tnum whitespace-nowrap">{f.money(p.price)}</td><td><Badge tone={TONE[p.availability_status]}>{label('availability', p.availability_status, t)}</Badge></td><td className="text-right">{editable && <span className="flex justify-end gap-1"><PlayerForm player={p} teams={choices} /><RemovePlayer player={p} /></span>}</td></tr>))}</Table>
        : <Empty title={all.length ? t('কোনো খেলোয়াড় মেলেনি', 'No players match') : t('এখনো কোনো খেলোয়াড় নেই', 'No players yet')}>{!all.length && t('আবেদন অনুমোদন করলে খেলোয়াড় এখানে আসবেন।', 'Players appear here once their application is approved.')}</Empty>}</Panel>
    </>
  )
}
