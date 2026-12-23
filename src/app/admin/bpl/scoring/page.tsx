import Link from 'next/link'
import { MatchLine } from '@/components/bpl/match-line'
import { LockButton } from '@/components/bpl/match-tools'
import { NoSeason } from '@/components/bpl/no-season'
import { LiveRefresh } from '@/components/live-refresh'
import { Button } from '@/components/ui/button'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { can } from '@/lib/auth'
import { getScoringMatches, openBpl } from '@/lib/bpl/data'
import { isDone } from '@/lib/bpl/text'
import { label } from '@/lib/labels'
import type { Row } from '@/lib/utils'

export default async function Scoring() {
  const { access, t, f, season } = await openBpl('/admin/bpl/scoring'); const manager = can(access, 'bpl.manage')
  if (manager && !season) return <NoSeason />
  const all = await getScoringMatches(access.id, manager, season?.id ?? null); const live = all.filter((m) => m.status === 'live'); const next = all.filter((m) => m.status === 'scheduled' && m.team_a_id && m.team_b_id); const done = all.filter(isDone).reverse()
  const line = (m: Row) => { const view = m.permission_level === 'read_only' || m.is_locked || isDone(m); return (
    <MatchLine key={m.id} match={m} t={t} f={f} note={!manager && <Badge className="mt-2" tone={m.permission_level === 'primary' ? 'green' : 'neutral'}>{label('scorerLevel', m.permission_level, t)}</Badge>}>
      <Button asChild variant={view ? 'outline' : m.status === 'live' ? 'danger' : 'primary'}><Link href={`/admin/bpl/scoring/${m.id}`}>{view ? t('স্কোর দেখুন', 'View score') : m.status === 'live' ? t('স্কোর দিন', 'Score now') : t('ম্যাচ শুরু', 'Start match')}</Link></Button>{manager && m.status === 'live' && <LockButton match={m} />}
    </MatchLine>) }
  return (
    <>
      <LiveRefresh tables={['bpl_matches', 'bpl_innings']} />
      <PageHead title={t('লাইভ স্কোরিং', 'Live scoring')}>{manager ? t('সিজনের সব ম্যাচ। স্কোরার কেবল নিজের ম্যাচ দেখতে পান।', 'Every match of the season. A scorer sees only assigned matches.') : t('আপনার দায়িত্বের ম্যাচ। ইন্টারনেট চলে গেলেও স্কোর দেওয়া যায়, সংযোগ ফিরলে নিজে থেকে পাঠানো হয়।', 'Your assigned matches. You can keep scoring without a connection; entries are sent when it returns.')}</PageHead>
      {all.length ? <div className="grid gap-5">
        {!!live.length && <Panel flush title={t('এখন লাইভ', 'Live now')}><ul className="divide-y">{live.map(line)}</ul></Panel>}
        {!!next.length && <Panel flush title={t('সামনের ম্যাচ', 'Upcoming')}><ul className="divide-y">{next.slice(0, 20).map(line)}</ul></Panel>}
        {!!done.length && <Panel flush title={t('সমাপ্ত', 'Completed')}><ul className="divide-y">{done.slice(0, 20).map(line)}</ul></Panel>}
        {!live.length && !next.length && !done.length && <Panel><Empty title={t('স্কোর দেওয়ার মতো ম্যাচ নেই', 'No matches ready to score')}>{t('দুই দল ঠিক হলে ম্যাচ এখানে আসবে।', 'Matches appear once both teams are decided.')}</Empty></Panel>}
      </div> : <Panel><Empty title={manager ? t('এই সিজনে কোনো ম্যাচ নেই', 'This season has no matches') : t('আপনাকে এখনো কোনো ম্যাচের দায়িত্ব দেওয়া হয়নি', 'No match has been assigned to you yet')}>{!manager && t('দায়িত্ব পেলে এখানে ও বার্তায় জানতে পারবেন।', 'You will see it here and get a notification.')}</Empty></Panel>}
    </>
  )
}
