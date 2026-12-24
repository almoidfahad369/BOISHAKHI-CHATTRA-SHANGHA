import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BplScoringConsole } from '@/components/bpl/scoring-console'
import { LiveRefresh } from '@/components/live-refresh'
import { Button } from '@/components/ui/button'
import { Empty, Panel } from '@/components/ui/display'
import { can } from '@/lib/auth'
import { getMatch, getSettings, openBpl } from '@/lib/bpl/data'
import { nameOf } from '@/lib/bpl/text'
import { label } from '@/lib/labels'

export default async function ScoreMatch({ params }: { params: Promise<{ id: string }> }) {
  const { access, t, f, client } = await openBpl('/admin/bpl/scoring'); const { id } = await params; const data = await getMatch(id)
  if (!data) notFound()
  const [{ data: level }, settings, { data: season }] = await Promise.all([client.rpc('bpl_match_level', { p_match: id }), getSettings(data.match.season_id), client.from('bpl_seasons').select('archived_at').eq('id', data.match.season_id).single()])
  if (!level) return <Panel><Empty title={t('এই ম্যাচের দায়িত্ব আপনার নয়', 'This match is not assigned to you')} action={<Button asChild><Link href="/admin/bpl/scoring">{t('আমার ম্যাচ', 'My matches')}</Link></Button>}>{t('ভুল মনে হলে BPL অ্যাডমিনকে জানান।', 'If this looks wrong, ask a BPL Admin.')}</Empty></Panel>
  const m = data.match; const manager = can(access, 'bpl.manage')
  return (
    <div className="mx-auto max-w-3xl">
      <LiveRefresh tables={['bpl_innings', 'bpl_balls']} filter={`match_id=eq.${id}`} /><LiveRefresh tables={['bpl_matches']} filter={`id=eq.${id}`} poll={60} />
      <div className="mb-3 flex flex-wrap justify-between gap-3 font-semibold text-brand"><Link href="/admin/bpl/scoring" className="hover:underline">{t('সব ম্যাচ', 'All matches')}</Link>{manager && <span className="flex gap-4"><Link href={`/admin/bpl/audit?match=${id}`} className="hover:underline">{t('এই ম্যাচের অডিট', 'Match audit')}</Link>{!!data.innings.length && <a href={`/api/admin/bpl/export/scorecard?match=${id}`} className="hover:underline">{t('স্কোরকার্ড PDF', 'Scorecard PDF')}</a>}</span>}</div>
      <p className="mb-3 text-muted-foreground">{[nameOf(m, f, 'tournament_name'), `${label('matchStage', m.stage, t)}${m.group_name ? ` ${m.group_name}` : ''}`, m.venue, m.match_datetime && f.dateTime(m.match_datetime)].filter(Boolean).join(', ')}</p>
      <BplScoringConsole data={data} level={season?.archived_at ? 'read_only' : level} auto={settings.auto_strike_rotation} autoEnd={settings.auto_end_innings} dls={settings.dls_enabled} />
    </div>
  )
}
