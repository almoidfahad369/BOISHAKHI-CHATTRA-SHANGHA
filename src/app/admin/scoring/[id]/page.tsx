import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ScoringConsole } from '@/components/admin/scoring-console'
import { LockedNote } from '@/components/bpl/sync-status'
import { OfflineReady } from '@/components/bpl/offline'
import { LiveRefresh } from '@/components/live-refresh'
import { LockMatch } from '@/components/live/admin-tools'
import { EventConsole } from '@/components/live/event-console'
import { Button } from '@/components/ui/button'
import { Empty, Panel } from '@/components/ui/display'
import { can, requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { getScorerView } from '@/lib/live/scorer'
import { loadMatch } from '@/lib/scoring'
import { db } from '@/lib/supabase/server'

export default async function Score({ params }: { params: Promise<{ id: string }> }) {
  const access = await requirePage('scoring.manage', 'matches.score')
  const [{ t, f }, { id }, client] = await Promise.all([getI18n(), params, db()])
  const { data: m } = await client.from('match_list').select('*').eq('id', id).maybeSingle(); if (!m) notFound()
  const seen = await getScorerView(id); const own = can(access, 'scoring.manage')
  if (!seen) return <Panel><Empty title={t('এই ম্যাচের দায়িত্ব আপনার নয়', 'This match is not assigned to you')} action={<Button asChild><Link href="/admin/scoring">{t('আমার ম্যাচ', 'My matches')}</Link></Button>}>{t('ভুল মনে হলে টুর্নামেন্ট অ্যাডমিনকে জানান।', 'If this looks wrong, ask a tournament admin.')}</Empty></Panel>
  const cricket = m.engine === 'cricket'; const data = cricket ? await loadMatch(id) : null
  return (
    <div className="mx-auto max-w-3xl">
      <OfflineReady scope="/admin/scoring" />
      <LiveRefresh tables={cricket ? ['innings', 'deliveries'] : ['match_events']} filter={`match_id=eq.${id}`} /><LiveRefresh tables={['matches']} filter={`id=eq.${id}`} poll={60} />
      <div className="mb-3 flex justify-between gap-3 font-semibold text-brand"><Link href="/admin/scoring" className="hover:underline">{t('সব ম্যাচ', 'All matches')}</Link><Link href={`/live/${m.public_slug}`} className="hover:underline">{t('দর্শকের স্কোরবোর্ড', 'Public scoreboard')}</Link></div>
      <p className="mb-3 text-muted-foreground">{[f.pick(m, 'tournament'), f.pick(m, 'sport'), f.pick(m, 'venue')].filter(Boolean).join(', ')}</p>
      {!data ? <EventConsole view={seen.view} saved={seen.saved} level={seen.level} locked={seen.locked} />
        : <>{(m.is_locked || seen.level === 'read_only') && <div className="stadium mb-3 rounded-lg p-3">{m.is_locked ? <LockedNote manager={seen.level === 'manage'} /> : t('আপনি এই ম্যাচ শুধু দেখতে পারবেন।', 'You can only view this match.')}</div>}
          <fieldset disabled={m.is_locked || seen.level === 'read_only'} className="min-w-0 disabled:opacity-60"><ScoringConsole data={data} manager={own} /></fieldset>{seen.level === 'manage' && m.status !== 'scheduled' && <div className="mt-3"><LockMatch id={id} locked={m.is_locked} /></div>}</>}
    </div>
  )
}
