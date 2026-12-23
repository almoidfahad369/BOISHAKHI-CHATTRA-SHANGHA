import { ApplicationList } from '@/components/bpl/application-list'
import { NoSeason } from '@/components/bpl/no-season'
import { SearchForm } from '@/components/admin/search-form'
import { Empty, PageHead, Panel } from '@/components/ui/display'
import { Select } from '@/components/ui/form'
import { Pager } from '@/components/ui/pager'
import { TabLinks } from '@/components/ui/tabs'
import { getApplications, getTeams, openBpl, signPhotos } from '@/lib/bpl/data'
import { nameOf } from '@/lib/bpl/text'
import { OPTIONS, type Option } from '@/lib/labels'
import type { Row } from '@/lib/utils'

const SIZE = 25
export default async function Applications({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { t, f, client, season, editable } = await openBpl('/admin/bpl/applications'); const q = await searchParams
  if (!season) return <NoSeason />
  const status = (OPTIONS.bplApplication as Option[]).some((o) => o[0] === q.status) ? q.status : undefined; const page = Math.max(1, Number(q.page) || 1)
  const [list, teams, areas, count] = await Promise.all([getApplications(season.id, { status, role: q.role, area: q.area, q: q.q, page, size: SIZE }), getTeams(season.id), client.from('areas').select('*').order('sort_order'), client.rpc('bpl_overview', { p_season: season.id })])
  const photos = await signPhotos(list.rows.map((r) => r.photo_url)); const counts = (count.data?.applications ?? {}) as Row
  const link = (extra: Record<string, string | undefined>) => `/admin/bpl/applications?${new URLSearchParams(Object.entries({ q: q.q, role: q.role, area: q.area, ...extra }).filter((x): x is [string, string] => !!x[1]))}`
  return (
    <>
      <PageHead title={t('খেলোয়াড়দের আবেদন', 'Player applications')}>{t('কেবল অনুমোদিত সদস্যরা আবেদন করতে পারেন। অনুমোদন দিলে সদস্য খেলোয়াড় তালিকায় যুক্ত হন।', 'Only approved members can apply. Approving adds the member to the player pool.')}</PageHead>
      <TabLinks label={t('অবস্থা', 'Status')} current={status ?? 'all'} tabs={[{ key: 'all', href: link({}), label: t('সব', 'All'), count: f.num(counts.total ?? 0) }, ...(OPTIONS.bplApplication as Option[]).map(([v, bn, en]) => ({ key: v, href: link({ status: v }), label: t(bn, en), count: f.num(counts[v] ?? 0) }))]} />
      <SearchForm q={q.q} placeholder={t('নাম, সদস্য আইডি বা মোবাইল', 'Name, member ID or mobile')}>{status && <input type="hidden" name="status" value={status} />}
        <Select name="role" defaultValue={q.role ?? ''} aria-label={t('ভূমিকা', 'Role')} className="w-40"><option value="">{t('সব ভূমিকা', 'All roles')}</option>{(OPTIONS.bplRole as Option[]).map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select>
        <Select name="area" defaultValue={q.area ?? ''} aria-label={t('এলাকা', 'Area')} className="w-44"><option value="">{t('সব এলাকা', 'All areas')}</option>{areas.data?.map((a) => <option key={a.id} value={a.id}>{f.pick(a)}</option>)}</Select>
      </SearchForm>
      <Panel flush>{list.rows.length ? <ApplicationList key={`${status}-${page}`} rows={list.rows.map((r) => ({ ...r, photo: photos[r.photo_url] }))} teams={teams.map((x) => ({ value: x.id, label: nameOf(x, f) }))} editable={editable} /> : <Empty title={t('কোনো আবেদন মেলেনি', 'No applications match')}>{counts.total ? t('ফিল্টার বদলে দেখুন।', 'Try different filters.') : t('সিজন সক্রিয় থাকলে সদস্যরা পোর্টালের “BPL” পাতা থেকে আবেদন করবেন।', 'When the season is active, members apply from the “BPL” page of their portal.')}</Empty>}</Panel>
      <Pager page={page} size={SIZE} total={list.total} base={link({ status })} />
    </>
  )
}
