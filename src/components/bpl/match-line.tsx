import type { ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { Badge, LiveBadge, TeamMark } from '@/components/ui/display'
import { bplResult, inningsOf, sideName } from '@/lib/bpl/text'
import { mediaUrl } from '@/lib/env'
import type { Format, T } from '@/lib/i18n'
import { TONE, label } from '@/lib/labels'
import { cn, type Row } from '@/lib/utils'

/** One match: teams with scores, where and when, status, and the buttons a screen adds. */
export function MatchLine({ match: m, t, f, children, note }: { match: Row; t: T; f: Format; children?: ReactNode; note?: ReactNode }) {
  const result = bplResult(m, f, t)
  return (
    <li className="grid gap-3 px-4 py-4 sm:px-5 lg:grid-cols-[1fr_auto] lg:items-center">
      <div className="min-w-0">
        <p className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.95rem] text-muted-foreground">{m.status === 'live' ? <LiveBadge>{t('লাইভ', 'Live')}</LiveBadge> : <Badge tone={TONE[m.status]}>{label('bplMatch', m.status, t)}</Badge>}{m.is_locked && m.status !== 'locked' && <Badge tone="red"><Lock className="size-3.5" aria-hidden />{t('লক করা', 'Locked')}</Badge>}<span>{t(`ম্যাচ ${f.num(m.match_no)}`, `Match ${m.match_no}`)}, {label('matchStage', m.stage, t)}{m.stage === 'group' && m.group_name && ` ${m.group_name}`}</span></p>
        <div className="grid max-w-xl gap-1.5">{(['a', 'b'] as const).map((s) => { const i = inningsOf(m, s); return (
          <p key={s} className={cn('flex items-center gap-3', m.winner_team_id && m.winner_team_id !== m[`team_${s}_id`] && 'text-muted-foreground')}><TeamMark name={sideName(m, s, f, t)} short={m[`${s}_short`]} color={m[`${s}_color`]} logo={mediaUrl(m[`${s}_logo`])} className="size-7 text-[0.75rem]" /><span className="min-w-0 flex-1 truncate font-semibold">{sideName(m, s, f, t)}</span>{i && <span className="tnum font-bold">{f.num(i.runs)}/{f.num(i.wickets)} <span className="font-medium text-muted-foreground">({f.overs(i.balls)})</span></span>}</p>) })}</div>
        <p className="mt-2 text-[0.95rem] text-muted-foreground">{[m.match_datetime ? f.dateTime(m.match_datetime) : t('সময় ঠিক হয়নি', 'Time not set'), m.venue, m.umpire_name && `${t('আম্পায়ার', 'Umpire')} ${m.umpire_name}`].filter(Boolean).join(', ')}</p>
        {result && <p className="mt-1 font-semibold text-brand">{result}{m.mom_bn && <span className="font-normal text-foreground">, {t('ম্যাচ সেরা', 'Man of the Match')} {f.pick(m, 'mom')}</span>}</p>}{note}
      </div>
      {children && <div className="flex flex-wrap gap-2 lg:max-w-72 lg:justify-end">{children}</div>}
    </li>
  )
}
