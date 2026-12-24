import Link from 'next/link'
import { getI18n } from '@/lib/i18n-server'
import { label } from '@/lib/labels'
import { teamName } from '@/lib/match'
import { cn, type Row } from '@/lib/utils'

export async function Bracket({ matches }: { matches: Row[] }) {
  const { t, f } = await getI18n()
  const rounds = [...Map.groupBy(matches.filter((m) => m.stage !== 'group'), (m) => m.round as number)].sort((a, b) => a[0] - b[0])
  if (!rounds.length) return null
  return (
    <div className="scroll-x pb-3" tabIndex={0} role="region" aria-label={t('নকআউট ড্র', 'Knockout draw')}>
      <div className="flex min-w-max gap-6">{rounds.map(([r, list]) => (
        <div key={r} className="flex w-64 flex-col"><h3 className="mb-3 text-lg text-muted-foreground">{list[0].stage === 'round' ? `${t('রাউন্ড', 'Round')} ${f.num(r)}` : label('matchStage', list[0].stage, t)}</h3>
          <ol className="flex flex-1 flex-col justify-around gap-4">{list.sort((a, b) => a.bracket_pos - b.bracket_pos).map((m) => (
            <li key={m.id}><Link href={`/live/${m.public_slug}`} className="block overflow-hidden rounded-lg border bg-card hover:border-primary">{(['a', 'b'] as const).map((s) => { const won = m.winner_team_id && m.winner_team_id === m[`team_${s}_id`]; const known = m[`team_${s}_id`]
              return <span key={s} className={cn('flex items-center justify-between gap-3 px-3 py-2', s === 'b' && 'border-t', won ? 'font-bold text-primary' : (m.winner_team_id || !known) && 'text-muted-foreground')}><span className="truncate">{teamName(m, s, f, t)}</span>{m.status !== 'scheduled' && <span className="tnum">{f.num(m[`score_${s}`])}</span>}</span> })}</Link></li>))}</ol>
        </div>))}</div>
    </div>
  )
}
