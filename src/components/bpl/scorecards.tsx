'use client'
import { Pencil } from 'lucide-react'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { rateOf, bowlerTakes, scorecard } from '@/lib/bpl/scorecard'
import { sideName } from '@/lib/bpl/text'
import { label } from '@/lib/labels'
import { cn, type Row } from '@/lib/utils'
import { bplApi } from './client'
import { Choose, FormDialog, Text } from './forms'

export function BallMark({ ball: b }: { ball: Row }) {
  const { t, f } = useI18n(); const extra = { wide: 'Wd', noball: 'Nb', bye: 'B', legbye: 'Lb' }[b.extra_type as string]; const taken = b.extra_type === 'wide' ? b.extra_runs - 1 : b.extra_type === 'noball' ? b.runs : b.extra_runs
  const hurt = b.wicket_type === 'retired_hurt'; const text = hurt ? 'R' : b.wicket_type ? 'W' : extra ? `${extra}${taken ? f.num(taken) : ''}` : f.num(b.runs)
  return <span title={b.wicket_type ? label('wicket', b.wicket_type, t) : undefined} className={cn('tnum grid h-9 min-w-9 place-items-center rounded-full border px-1.5 text-[0.95rem] font-bold', b.wicket_type && !hurt ? 'border-transparent bg-[#d90429] text-white' : b.runs === 6 ? 'border-transparent bg-gold text-[#10231a]' : b.runs === 4 ? 'border-transparent bg-[#4fd07d] text-[#04170d]' : 'bg-muted')}>{text}</span>
}

type Props = { innings: Row[]; balls: Row[]; players: Row[] }
const useNames = (players: Row[]) => { const { f } = useI18n(); return (id: string | null) => f.pick(players.find((p) => p.id === id)) || '—' }

export function Scorecards({ innings, balls, players, m }: Props & { m: Row }) {
  const { t, f } = useI18n(); const who = useNames(players); const cell = 'py-2 pl-3 text-right'
  const how = (out: Row | null) => (!out ? t('অপরাজিত', 'not out') : out.type === 'run_out' ? `${label('wicket', 'run_out', t)}${out.fielder_id ? ` (${who(out.fielder_id)})` : ''}` : `${label('wicket', out.type, t)}${out.type === 'caught' && out.fielder_id ? ` ${who(out.fielder_id)}` : ''}${bowlerTakes(out.type) ? `, ${t('বোলার', 'b')} ${who(out.bowler_id)}` : ''}`)
  return (
    <>{innings.map((i) => { const c = scorecard(i, balls.filter((b) => b.innings_id === i.id)); const x = i.extras_json ?? {}; const extras = balls.filter((b) => b.innings_id === i.id).reduce((s, b) => s + b.extra_runs, 0); return (
      <details key={i.id} open={innings.length === 1 || i.number === innings.length} className="rounded-lg border bg-card p-4 sm:p-5">
        <summary className="flex cursor-pointer flex-wrap justify-between gap-3 font-display text-xl font-bold"><span>{sideName(m, i.batting_team_id === m.team_a_id ? 'a' : 'b', f, t)}</span><span className="tnum">{f.num(i.total_runs)}/{f.num(i.wickets)} ({f.overs(i.legal_balls)})</span></summary>
        <div className="scroll-x"><table className="tnum mt-3 w-full"><thead><tr className="border-b text-left text-[0.95rem] text-muted-foreground"><th className="py-2 font-medium">{t('ব্যাটিং', 'Batting')}</th><th className={cn(cell, 'font-medium')}>{t('রান', 'R')}</th><th className={cn(cell, 'font-medium')}>{t('বল', 'B')}</th><th className={cn(cell, 'font-medium')}>{t('চার', '4s')}</th><th className={cn(cell, 'font-medium')}>{t('ছক্কা', '6s')}</th><th className={cn(cell, 'font-medium')}>{t('স্ট্রা.রে.', 'SR')}</th></tr></thead><tbody className="divide-y">{c.batting.map((b) => <tr key={b.player_id}><td className="py-2"><span className="font-semibold">{who(b.player_id)}</span><span className="block text-[0.9rem] text-muted-foreground">{how(b.out)}</span></td><td className={cn(cell, 'font-bold')}>{f.num(b.runs)}</td><td className={cell}>{f.num(b.balls)}</td><td className={cell}>{f.num(b.fours)}</td><td className={cell}>{f.num(b.sixes)}</td><td className={cell}>{b.balls ? f.num((b.runs * 100) / b.balls, 1) : '—'}</td></tr>)}</tbody></table></div>
        <p className="border-t py-2"><span className="text-muted-foreground">{t('অতিরিক্ত', 'Extras')}</span> <span className="tnum font-semibold">{f.num(extras)}</span>{i.is_closed && extras > 0 && <span className="text-muted-foreground"> ({t('ওয়াইড', 'wd')} {f.num(x.wide ?? 0)}, {t('নো', 'nb')} {f.num(x.noball ?? 0)}, {t('বাই', 'b')} {f.num(x.bye ?? 0)}, {t('লেগ বাই', 'lb')} {f.num(x.legbye ?? 0)})</span>}</p>
        {!!c.fall.length && <p className="border-t py-2 text-[0.95rem]"><span className="text-muted-foreground">{t('উইকেট পতন', 'Fall of wickets')}: </span>{c.fall.map((w) => `${f.num(w.runs)}/${f.num(w.wicket)} (${who(w.player_id)}, ${f.overs(w.balls)})`).join(', ')}</p>}
        <div className="scroll-x"><table className="tnum mt-2 w-full"><thead><tr className="border-b text-left text-[0.95rem] text-muted-foreground"><th className="py-2 font-medium">{t('বোলিং', 'Bowling')}</th><th className={cn(cell, 'font-medium')}>{t('ওভার', 'O')}</th><th className={cn(cell, 'font-medium')}>{t('মেডেন', 'M')}</th><th className={cn(cell, 'font-medium')}>{t('রান', 'R')}</th><th className={cn(cell, 'font-medium')}>{t('উইকেট', 'W')}</th><th className={cn(cell, 'font-medium')}>{t('ইকো.', 'Econ')}</th></tr></thead><tbody className="divide-y">{c.bowling.map((b) => <tr key={b.player_id}><td className="py-2 font-semibold">{who(b.player_id)}</td><td className={cell}>{f.overs(b.balls)}</td><td className={cell}>{f.num(b.maidens)}</td><td className={cell}>{f.num(b.runs)}</td><td className={cn(cell, 'font-bold')}>{f.num(b.wickets)}</td><td className={cell}>{b.balls ? f.num(rateOf(b.runs, b.balls), 2) : '—'}</td></tr>)}</tbody></table></div>
      </details>) })}</>
  )
}

/** Ball by ball, newest over first. A BPL Admin can correct the runs of an earlier ball. */
export function Overs({ innings, balls, players, correct }: Props & { correct: boolean }) {
  const { t, f } = useI18n(); const who = useNames(players)
  if (!balls.length) return null
  return (
    <details className="rounded-lg border bg-card p-4 sm:p-5"><summary className="cursor-pointer font-display text-xl font-bold">{t('বল-বাই-বল', 'Ball by ball')}</summary>
      {[...innings].reverse().map((i) => { const own = balls.filter((b) => b.innings_id === i.id); const overs = [...new Set(own.map((b) => b.over_no as number))].reverse(); return !!overs.length && (
        <div key={i.id} className="mt-4"><h3 className="text-lg">{i.number === 1 ? t('প্রথম ইনিংস', 'First innings') : t('দ্বিতীয় ইনিংস', 'Second innings')}</h3>
          {overs.map((o) => { const list = own.filter((b) => b.over_no === o); return (
            <details key={o} className="border-t py-2"><summary className="flex cursor-pointer flex-wrap items-center gap-2"><span className="tnum w-16 text-muted-foreground">{t('ওভার', 'Over')} {f.num(o + 1)}</span>{list.map((b) => <BallMark key={b.id} ball={b} />)}</summary>
              <ul className="mt-2 divide-y">{list.map((b) => <li key={b.id} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0"><span className="tnum mr-2 text-muted-foreground">{f.num(o)}.{f.num(b.ball_no)}</span>{who(b.bowler_id)} {t('থেকে', 'to')} {who(b.batsman_id)}: <strong>{f.num(b.runs + b.extra_runs)}</strong>{b.wicket_type && `, ${label('wicket', b.wicket_type, t)} (${who(b.dismissed_id)})`}</span>{correct && b.id !== b.client_uuid && <Correct ball={b} />}</li>)}</ul></details>) })}</div>) })}
    </details>
  )
}
function Correct({ ball: b }: { ball: Row }) {
  const { t, f } = useI18n(); const illegal = b.extra_type === 'wide' || b.extra_type === 'noball'
  const kinds = illegal ? [{ value: 'wide', label: t('ওয়াইড', 'Wide') }, { value: 'noball', label: t('নো বল', 'No ball') }] : [{ value: '', label: t('স্বাভাবিক বল', 'Normal ball') }, { value: 'bye', label: t('বাই', 'Bye') }, { value: 'legbye', label: t('লেগ বাই', 'Leg bye') }]
  return (
    <FormDialog stadium danger title={t(`${f.num(b.over_no)}.${f.num(b.ball_no)} বল সংশোধন`, `Correct ball ${b.over_no}.${b.ball_no}`)} description={t('আগের ও নতুন মান দুটোই অডিটে থাকবে। স্কোর, ফল ও পয়েন্ট আবার হিসাব হবে।', 'Both values are kept in the audit trail. The score, result and points are worked out again.')} submit={t('সংশোধন করুন', 'Correct')} success={t('বল সংশোধন হয়েছে', 'Ball corrected')} send={(v) => bplApi('PATCH', `balls/${b.id}`, v)} trigger={<Button size="icon" variant="outline" aria-label={t(`${f.num(b.over_no)}.${f.num(b.ball_no)} বল সংশোধন`, `Correct ball ${b.over_no}.${b.ball_no}`)}><Pencil aria-hidden /></Button>}>
      <Choose name="extra_type" label={t('বলের ধরন', 'Kind of ball')} options={kinds} value={b.extra_type ?? ''} className="sm:col-span-2" />
      <Text name="runs" label={t('ব্যাট থেকে রান', 'Runs off the bat')} type="number" min={0} max={6} required value={b.runs} hint={t('ওয়াইড বা বাই হলে ০', '0 for a wide or a bye')} /><Text name="extra_runs" label={t('দৌড়ে অতিরিক্ত রান', 'Extra runs taken')} type="number" min={0} max={6} required value={b.extra_runs - (illegal ? 1 : 0)} hint={t('ওয়াইড/নো বলের ১ রান নিজে যোগ হয়', 'The wide or no-ball run is added for you')} />
      <Text name="reason" label={t('কারণ', 'Reason')} required minLength={5} maxLength={300} className="sm:col-span-2" />
    </FormDialog>
  )
}
