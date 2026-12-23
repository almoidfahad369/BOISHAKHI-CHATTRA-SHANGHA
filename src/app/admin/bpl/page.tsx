import Link from 'next/link'
import { ClipboardList, Radio, Swords } from 'lucide-react'
import { MatchLine } from '@/components/bpl/match-line'
import { NoSeason } from '@/components/bpl/no-season'
import { LiveRefresh } from '@/components/live-refresh'
import { Button } from '@/components/ui/button'
import { Badge, Empty, PageHead, Panel, Stat } from '@/components/ui/display'
import { getApplications, getMatches, openBpl } from '@/lib/bpl/data'
import { nameOf } from '@/lib/bpl/text'
import { label } from '@/lib/labels'
import type { Row } from '@/lib/utils'

export default async function Overview() {
  const { t, f, client, season } = await openBpl('/admin/bpl')
  if (!season) return <NoSeason />
  const [{ data: o, error }, pending, matches] = await Promise.all([client.rpc('bpl_overview', { p_season: season.id }), getApplications(season.id, { status: 'pending', size: 6 }), getMatches(season.id, { status: ['live', 'scheduled'], limit: 40 })])
  if (error) throw new Error(error.message)
  const next = [...matches].sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live')).slice(0, 4); const live = matches.filter((m) => m.status === 'live'); const a = o.applications as Row; const m = o.matches as Row
  const more = (href: string, text: string) => <Link href={href} className="font-semibold text-brand hover:underline">{text}</Link>
  return (
    <>
      <LiveRefresh tables={['bpl_matches', 'bpl_innings']} poll={30} />
      <PageHead title={nameOf(season, f)} action={<div className="flex flex-wrap gap-2"><Button asChild variant={a.pending ? 'primary' : 'outline'}><Link href="/admin/bpl/applications?status=pending"><ClipboardList aria-hidden />{t('আবেদন অনুমোদন', 'Approve pending')}{!!a.pending && ` (${f.num(a.pending)})`}</Link></Button><Button asChild variant="outline"><Link href="/admin/bpl/matches"><Swords aria-hidden />{t('ম্যাচ তৈরি', 'Create match')}</Link></Button><Button asChild variant={live.length ? 'danger' : 'outline'}><Link href={live.length === 1 ? `/admin/bpl/scoring/${live[0].id}` : '/admin/bpl/scoring'}><Radio aria-hidden />{t('লাইভ স্কোরিং', 'Open live scoring')}</Link></Button></div>}>
        <Badge tone={season.is_active ? 'green' : 'neutral'}>{season.is_active ? t('সক্রিয় সিজন', 'Active season') : season.archived_at ? t('আর্কাইভ', 'Archived') : t('সক্রিয় নয়', 'Not active')}</Badge>
      </PageHead>
      <dl className="mb-5 grid grid-cols-2 gap-x-6 gap-y-5 rounded-lg border bg-card p-5 lg:grid-cols-4">
        <Stat label={t('মোট আবেদন', 'Applications')} value={f.num(a.total)} note={t(`অপেক্ষমাণ ${f.num(a.pending)}, অনুমোদিত ${f.num(a.approved)}, প্রত্যাখ্যাত ${f.num(a.rejected)}`, `${a.pending} pending, ${a.approved} approved, ${a.rejected} rejected`)} />
        <Stat label={t('দল', 'Teams')} value={f.num(o.teams)} note={t(`খেলোয়াড় ${f.num(o.players)} জন`, `${o.players} players`)} />
        <Stat label={t('সামনের ম্যাচ', 'Upcoming matches')} value={f.num(m.scheduled)} note={t(`লাইভ ${f.num(m.live)}, সমাপ্ত ${f.num(m.completed)}`, `${m.live} live, ${m.completed} completed`)} />
        <Stat label={t('সক্রিয় স্কোরার', 'Active scorers')} value={f.num(o.scorers)} />
      </dl>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel flush title={t('অপেক্ষমাণ আবেদন', 'Pending applications')} action={more('/admin/bpl/applications', t('সব আবেদন', 'All applications'))}>{pending.rows.length ? <ul className="divide-y">{pending.rows.map((x) => <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5"><span className="min-w-0"><span className="block truncate font-semibold">{f.pick(x)}</span><span className="text-[0.95rem] text-muted-foreground">{x.membership_id}, {f.pick(x, 'area')}</span></span><Badge>{label('bplRole', x.playing_role, t)}</Badge></li>)}</ul> : <p className="px-5 py-6 text-muted-foreground">{t('কোনো আবেদন অপেক্ষায় নেই।', 'Nothing is waiting.')}</p>}</Panel>
        <Panel flush title={t('লাইভ ও সামনের ম্যাচ', 'Live and next matches')} action={more('/admin/bpl/matches', t('সব ম্যাচ', 'All matches'))}>{next.length ? <ul className="divide-y">{next.map((x) => <MatchLine key={x.id} match={x} t={t} f={f} />)}</ul> : <Empty title={t('কোনো ম্যাচ নির্ধারিত নেই', 'No matches scheduled')} action={more('/admin/bpl/tournaments', t('সূচি তৈরি করুন', 'Generate fixtures'))} />}</Panel>
      </div>
    </>
  )
}
