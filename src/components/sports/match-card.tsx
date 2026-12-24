import Link from 'next/link'
import { MapPin } from 'lucide-react'
import { getI18n } from '@/lib/i18n-server'
import { mediaUrl } from '@/lib/env'
import { label } from '@/lib/labels'
import { resultText, sideScore, teamName } from '@/lib/match'
import { cn, type Row } from '@/lib/utils'
import { LiveBadge, TeamMark } from '@/components/ui/display'

export async function MatchCard({ match: m, showTournament, className }: { match: Row; showTournament?: boolean; className?: string }) {
  const { t, f } = await getI18n()
  return (
    <Link href={`/live/${m.public_slug}`} className={cn('flex h-full flex-col rounded-lg border bg-card p-4 transition-colors hover:border-primary', className)}>
      <div className="mb-3 flex items-center justify-between gap-3 text-[0.95rem] text-muted-foreground">
        <span className="truncate">{showTournament ? f.pick(m, 'tournament') : `${label('matchStage', m.stage, t)}, ${t('ম্যাচ', 'match')} ${f.num(m.match_no)}`}</span>
        {m.status === 'live' ? <LiveBadge>{t('লাইভ', 'Live')}</LiveBadge> : <time className="whitespace-nowrap" dateTime={m.scheduled_at ?? undefined}>{m.scheduled_at ? f.dateTime(m.scheduled_at) : t('সময় পরে জানানো হবে', 'Time to be announced')}</time>}
      </div>
      <div className="grid gap-2">
        {(['a', 'b'] as const).map((s) => {
          const score = sideScore(m, s, f); const lost = m.winner_team_id && m.winner_team_id !== m[`team_${s}_id`]
          return (
            <div key={s} className={cn('flex items-center gap-3', lost && 'text-muted-foreground')}>
              <TeamMark name={teamName(m, s, f, t)} short={m[`${s}_short`]} color={m[`${s}_color`]} logo={mediaUrl(m[`${s}_logo`])} className="size-9 text-[0.85rem]" />
              <span className="min-w-0 flex-1 truncate font-display text-lg font-semibold">{teamName(m, s, f, t)}</span>
              {score && <span className="tnum whitespace-nowrap text-xl font-bold">{score.main}{score.note && <span className="ml-1.5 text-[0.95rem] font-medium text-muted-foreground">({score.note})</span>}</span>}
            </div>
          )
        })}
      </div>
      <p className="mt-auto flex items-center gap-1.5 pt-3 text-[0.95rem] text-muted-foreground">
        {resultText(m, f, t) || (m.venue_bn && <><MapPin className="size-4 shrink-0" aria-hidden />{f.pick(m, 'venue')}</>) || label('matchStatus', m.status, t)}
      </p>
    </Link>
  )
}
