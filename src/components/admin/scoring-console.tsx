'use client'
import { useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeftRight, Undo2 } from 'lucide-react'
import { closeInnings, recordBall, setCrease, setManOfMatch, setResult, startInnings, startMatch, undoBall, type Ball as BallInput } from '@/actions/sports'
import { ConfirmButton } from '@/components/confirm-button'
import { useI18n } from '@/components/i18n-provider'
import { Ball } from '@/components/sports/ball'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Select } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import { OPTIONS } from '@/lib/labels'
import { rate, resultText, teamName } from '@/lib/match'
import type { MatchData } from '@/lib/scoring'
import { cn, type Row } from '@/lib/utils'

const read = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string> }
const Box = ({ title, children }: { title?: string; children: ReactNode }) => <section className="rounded-lg border bg-card p-4 sm:p-5">{title && <h2 className="mb-4 text-xl">{title}</h2>}{children}</section>

function Pick({ name, text, list, value, onChange, optional, empty }: { name?: string; text: string; list: Row[]; value?: string; onChange?: (v: string) => void; optional?: boolean; empty?: string }) {
  const { t, f } = useI18n()
  return <Field label={text} required={!optional}>{(p) => <Select {...p} name={name} required={!optional} {...(onChange ? { value: value ?? '', onChange: (e) => onChange(e.target.value) } : { defaultValue: value ?? '' })}><option value="">{empty ?? t('বাছাই করুন', 'Choose')}</option>{list.map((x) => <option key={x.id} value={x.id}>{f.pick(x)}</option>)}</Select>}</Field>
}

/** Cricket in the general tournaments. The other sports use components/live/event-console. */
export function ScoringConsole({ data, manager }: { data: MatchData; manager: boolean }) {
  const { t, f } = useI18n(); const { run, pending } = useAction(); const { match: m, players } = data
  const teams = (['a', 'b'] as const).filter((s) => m[`team_${s}_id`]).map((s) => ({ id: m[`team_${s}_id`] as string, name_bn: m[`${s}_bn`], name_en: m[`${s}_en`] }) as Row)
  const last = data.innings.at(-1)
  return (
    <div className="stadium grid gap-4 rounded-lg p-3 sm:p-5">
      <header className="grid gap-2">
        {(['a', 'b'] as const).map((s) => { const i = data.innings.find((x) => x.batting_team_id === m[`team_${s}_id`]); return (
          <div key={s} className="flex items-baseline justify-between gap-3"><h1 className="truncate text-2xl">{teamName(m, s, f, t)}</h1><p className="tnum text-3xl font-extrabold">{i ? <>{f.num(i.runs)}/{f.num(i.wickets)} <span className="text-lg font-medium text-muted-foreground">({f.overs(i.legal_balls)})</span></> : '—'}</p></div>) })}
        <p className="font-semibold text-gold">{resultText(m, f, t)}</p>
      </header>
      {m.status === 'scheduled' && (teams.length < 2 ? <Box><p>{t('দুই দল ঠিক না হওয়া পর্যন্ত ম্যাচ শুরু করা যাবে না।', 'Both teams must be decided before the match can start.')}</p></Box> : (
        <Box title={t('টস', 'Toss')}><form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { const v = read(e); run(() => startMatch(m.id, v.toss ?? null, v.decision ?? null)) }}><Pick name="toss" text={t('টস জিতেছে', 'Toss won by')} list={teams} /><Field label={t('সিদ্ধান্ত', 'Chose to')}>{(p) => <Select {...p} name="decision"><option value="bat">{t('ব্যাটিং', 'Bat')}</option><option value="bowl">{t('বোলিং', 'Bowl')}</option></Select>}</Field><Button type="submit" size="lg" loading={pending} className="sm:col-span-2">{t('ম্যাচ লাইভ করুন', 'Go live')}</Button></form></Box>))}
      {m.status === 'live' && (!last || (last.is_closed && last.number === 1) ? <InningsForm m={m} players={players} last={last} teams={teams} /> : !last.is_closed && <Pad key={last.id} data={data} i={last} />)}
      {manager && m.status === 'completed' && !!players.length && <Box title={t('ম্যাচ সেরা', 'Player of the match')}><div className="max-w-sm"><Pick text={t('খেলোয়াড়', 'Player')} list={players} value={m.mom_player_id ?? ''} onChange={(v) => { if (v) run(() => setManOfMatch(m.id, v), { success: t('সংরক্ষণ হয়েছে', 'Saved') }) }} /></div></Box>}
      {(m.status === 'live' || (m.status === 'completed' && !!data.balls.length)) && <div className="flex flex-wrap gap-2 border-t pt-4">{m.status === 'completed' ? <Button variant="outline" loading={pending} onClick={() => run(() => undoBall(m.id))}><Undo2 aria-hidden />{t('শেষ বল বাতিল করে ম্যাচ খুলুন', 'Undo last ball and reopen')}</Button> : manager && <Decide m={m} teams={teams} />}</div>}
    </div>
  )
}

function InningsForm({ m, players, last, teams }: { m: Row; players: Row[]; last?: Row; teams: Row[] }) {
  const { t, f } = useI18n(); const { run, pending } = useAction()
  const tossBat = m.toss_winner_id && (m.toss_decision === 'bat' ? m.toss_winner_id : m.toss_winner_id === m.team_a_id ? m.team_b_id : m.team_a_id)
  const [batting, setBatting] = useState<string>(last ? last.bowling_team_id : tossBat || m.team_a_id)
  const bat = players.filter((p) => p.team_id === batting); const bowl = players.filter((p) => p.team_id && p.team_id !== batting)
  if (teams.some((x) => players.filter((p) => p.team_id === x.id).length < 2)) return <Box><p>{t('দুই দলেই কমপক্ষে ২ জন খেলোয়াড় যোগ করুন, তারপর ইনিংস শুরু করা যাবে।', 'Add at least 2 players to each team before starting the innings.')}</p></Box>
  return (
    <Box title={last ? t(`দ্বিতীয় ইনিংস, লক্ষ্য ${f.num(last.runs + 1)}`, `Second innings, target ${last.runs + 1}`) : t('প্রথম ইনিংস', 'First innings')}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { const v = read(e); run(() => startInnings(m.id, { batting, striker: v.s, nonStriker: v.n, bowler: v.b })) }}>
        {last ? <p className="self-end font-display text-xl font-bold">{t('ব্যাটিং', 'Batting')} {f.pick(teams.find((x) => x.id === batting))}</p> : <Pick text={t('ব্যাটিং দল', 'Batting team')} list={teams} value={batting} onChange={(v) => v && setBatting(v)} />}
        <Pick key={`b${batting}`} name="b" text={t('প্রথম বোলার', 'Opening bowler')} list={bowl} /><Pick key={`s${batting}`} name="s" text={t('স্ট্রাইকার', 'Striker')} list={bat} /><Pick key={`n${batting}`} name="n" text={t('নন-স্ট্রাইকার', 'Non-striker')} list={bat} />
        <Button type="submit" size="lg" loading={pending} className="sm:col-span-2">{t('ইনিংস শুরু', 'Start innings')}</Button>
      </form>
    </Box>
  )
}

/** One tap per ball. Extras are a mode; wickets open a short form. */
function Pad({ data, i }: { data: MatchData; i: Row }) {
  const { t, f } = useI18n(); const { run, pending } = useAction(); const { match: m, players } = data
  const [extra, setExtra] = useState<string | null>(null); const [wicket, setWicket] = useState(false)
  const who = (id: string | null) => f.pick(players.find((p) => p.id === id)) || '—'
  const balls = data.balls.filter((b) => b.innings_id === i.id); const last = balls.at(-1); const out = new Set(balls.map((b) => b.dismissed_id).filter(Boolean))
  const bat = players.filter((p) => p.team_id === i.batting_team_id && !out.has(p.id)); const bowl = players.filter((p) => p.team_id === i.bowling_team_id)
  const freshOver = !i.bowler_id && !!last; const next = freshOver ? bowl.filter((p) => p.id !== last.bowler_id) : bowl
  const over = balls.filter((b) => b.over_no === (freshOver ? last.over_no : Math.floor(i.legal_balls / 6)))
  const figure = data.bowling.find((b) => b.innings_id === i.id && b.player_id === i.bowler_id)
  const need = i.target ? i.target - i.runs : null; const left = i.overs_limit * 6 - i.legal_balls
  const send = (b: BallInput) => run(() => recordBall(i.id, b), { onSuccess: () => { setExtra(null); setWicket(false) } })
  const tap = (n: number) => send(extra === null ? { runs: n } : extra === 'noball' ? { runs: n, extra } : { runs: 0, extra, extraRuns: n })
  const line = (id: string | null, on: boolean) => { const s = data.batting.find((b) => b.innings_id === i.id && b.player_id === id); return <p className={cn('flex justify-between gap-3 py-1.5', on && 'font-bold')}><span className="truncate">{who(id)}{on && <span className="text-gold"> *</span>}</span><span className="tnum">{f.num(s?.runs ?? 0)} ({f.num(s?.balls ?? 0)})</span></p> }
  const modes: [string, string][] = [['wide', t('ওয়াইড', 'Wide')], ['noball', t('নো বল', 'No ball')], ['bye', t('বাই', 'Bye')], ['legbye', t('লেগ বাই', 'Leg bye')]]
  const help: Record<string, string> = { wide: t('ওয়াইডের সাথে দৌড়ে কত রান? শুধু ওয়াইড হলে ০ চাপুন।', 'Runs taken on the wide? Tap 0 for the wide only.'), noball: t('নো বলে ব্যাট থেকে কত রান? না হলে ০ চাপুন।', 'Runs off the bat on the no ball? Tap 0 for none.'), bye: t('কত রান বাই?', 'How many byes?'), legbye: t('কত রান লেগ বাই?', 'How many leg byes?') }
  const undo = <Button variant="outline" disabled={pending || !last} onClick={() => run(() => undoBall(m.id))}><Undo2 aria-hidden />{t('শেষ বল বাতিল', 'Undo ball')}</Button>
  return (
    <>
      <Box>
        <div className="grid gap-x-8 sm:grid-cols-2">
          <div className="divide-y">{line(i.striker_id, true)}{line(i.non_striker_id, false)}</div>
          <div className="divide-y"><p className="flex justify-between gap-3 py-1.5"><span className="truncate">{who(i.bowler_id)}</span><span className="tnum">{f.num(figure?.wickets ?? 0)}/{f.num(figure?.runs ?? 0)} ({f.overs(figure?.balls ?? 0)})</span></p><p className="flex justify-between gap-3 py-1.5 text-muted-foreground"><span>{t('রান রেট', 'Run rate')} {f.num(rate(i.runs, i.legal_balls), 2)}</span>{need !== null && left > 0 && <span>{t('দরকার', 'Need')} {f.num(need)}, {t('রেট', 'RRR')} {f.num(rate(need, left), 2)}</span>}</p></div>
        </div>
        <div className="mt-3 flex min-h-9 flex-wrap items-center gap-1.5 border-t pt-3"><span className="mr-1 text-muted-foreground">{t('এই ওভার', 'This over')}</span>{over.map((b) => <Ball key={b.id} ball={b} f={f} />)}</div>
      </Box>
      {!i.striker_id || !i.non_striker_id || !i.bowler_id ? (
        <>
          <Box title={!i.bowler_id ? t('ওভার শেষ, পরের বোলার', 'Over complete. Who bowls next?') : t('নতুন ব্যাটার', 'New batter')}>
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { const v = read(e); run(() => setCrease(i.id, i.striker_id ?? v.s, i.non_striker_id ?? v.n, i.bowler_id ?? v.b)) }}>
              {!i.striker_id && <Pick name="s" text={t('স্ট্রাইকার', 'Striker')} list={bat.filter((p) => p.id !== i.non_striker_id)} />}{!i.non_striker_id && <Pick name="n" text={t('নন-স্ট্রাইকার', 'Non-striker')} list={bat.filter((p) => p.id !== i.striker_id)} />}{!i.bowler_id && <Pick name="b" text={t('বোলার', 'Bowler')} list={next} />}
              <Button type="submit" size="lg" loading={pending} className="self-end">{t('খেলা চালান', 'Continue')}</Button>
            </form>
          </Box>
          <div>{undo}</div>
        </>
      ) : (
        <Box>
          <div role="group" aria-label={t('অতিরিক্ত', 'Extras')} className="mb-3 grid grid-cols-4 gap-2">{modes.map(([k, l]) => <Button key={k} variant={extra === k ? 'gold' : 'outline'} aria-pressed={extra === k} className="px-1" onClick={() => setExtra(extra === k ? null : k)}>{l}</Button>)}</div>
          {extra && <p className="mb-3 text-muted-foreground" aria-live="polite">{help[extra]}</p>}
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {[0, 1, 2, 3, 4, 5, 6].map((n) => <button key={n} type="button" disabled={pending || (n === 0 && ['bye', 'legbye'].includes(extra ?? '')) || (n === 6 && extra !== null && extra !== 'noball')} onClick={() => tap(n)} className={cn('tnum min-h-16 rounded-lg text-3xl font-extrabold transition-transform active:translate-y-px disabled:opacity-35 sm:min-h-20', n === 6 ? 'bg-gold text-[#10231a]' : n === 4 ? 'bg-[#4fd07d] text-[#04170d]' : 'bg-muted hover:brightness-125')}>{f.num(n)}</button>)}
            <button type="button" disabled={pending || extra === 'bye' || extra === 'legbye'} onClick={() => setWicket(true)} className="min-h-16 rounded-lg bg-[#d90429] font-display text-xl font-extrabold text-white transition-transform sm:text-2xl active:translate-y-px disabled:opacity-35 sm:min-h-20">{t('আউট', 'OUT')}</button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">{undo}<Button variant="outline" disabled={pending} onClick={() => run(() => setCrease(i.id, i.non_striker_id, i.striker_id, i.bowler_id))}><ArrowLeftRight aria-hidden />{t('স্ট্রাইক বদল', 'Swap strike')}</Button><ConfirmButton size="md" title={t('ইনিংস শেষ করবেন?', 'End the innings?')} body={i.number === 1 ? t('এরপর দ্বিতীয় ইনিংস শুরু হবে।', 'The second innings starts next.') : t('বর্তমান স্কোর অনুযায়ী ম্যাচের ফল ঠিক হবে।', 'The match result is decided on the current score.')} confirm={t('ইনিংস শেষ', 'End innings')} action={() => closeInnings(i.id)}>{t('ইনিংস শেষ', 'End innings')}</ConfirmButton></div>
        </Box>
      )}
      <Dialog stadium open={wicket} onOpenChange={setWicket} title={t('উইকেট', 'Wicket')}><WicketForm i={i} extra={extra} who={who} bowl={bowl} bat={bat.filter((p) => p.id !== i.striker_id && p.id !== i.non_striker_id)} pending={pending} send={send} /></Dialog>
    </>
  )
}

function WicketForm({ i, extra, who, bowl, bat, pending, send }: { i: Row; extra: string | null; who: (id: string) => string; bowl: Row[]; bat: Row[]; pending: boolean; send: (b: BallInput) => void }) {
  const { t, f } = useI18n(); const kinds = OPTIONS.wicket.filter(([k]) => !['other', 'retired_out', 'retired_hurt'].includes(k) && (extra === 'noball' ? k === 'run_out' : extra === 'wide' ? ['run_out', 'stumped', 'hit_wicket'].includes(k) : true)); const [kind, setKind] = useState<string>(kinds[0][0])
  return (
    <form className="grid gap-4" onSubmit={(e) => { const v = read(e); const runs = Number(v.runs ?? 0); send({ runs: extra === 'wide' ? 0 : runs, extra, extraRuns: extra === 'wide' ? runs : 0, wicket: kind, dismissed: v.dismissed ?? i.striker_id, fielder: v.fielder, next: v.next }) }}>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('কীভাবে আউট', 'How out')}>{kinds.map(([k, bn, en]) => <Button key={k} variant={kind === k ? 'gold' : 'outline'} aria-pressed={kind === k} className="px-1" onClick={() => setKind(k)}>{t(bn, en)}</Button>)}</div>
      {kind === 'run_out' && <div className="grid grid-cols-2 gap-4"><Field label={t('কে আউট', 'Who is out')}>{(p) => <Select {...p} name="dismissed"><option value={i.striker_id}>{who(i.striker_id)}</option><option value={i.non_striker_id}>{who(i.non_striker_id)}</option></Select>}</Field><Field label={t('সম্পূর্ণ রান', 'Runs completed')}>{(p) => <Select {...p} name="runs">{[0, 1, 2, 3].map((n) => <option key={n} value={n}>{f.num(n)}</option>)}</Select>}</Field></div>}
      {['caught', 'run_out', 'stumped'].includes(kind) && <Pick name="fielder" text={kind === 'caught' ? t('ক্যাচ নিয়েছেন', 'Caught by') : t('ফিল্ডার', 'Fielder')} list={bowl} optional empty={t('নির্দিষ্ট নয়', 'Not recorded')} />}
      {i.wickets + 1 < i.max_wickets && !!bat.length && <Pick name="next" text={t('পরের ব্যাটার', 'Next batter')} list={bat} />}
      <Button type="submit" variant="danger" size="lg" loading={pending}>{t('উইকেট নিশ্চিত করুন', 'Confirm wicket')}</Button>
    </form>
  )
}

/** A cricket match that ends without play. Results by runs or wickets are worked out when the innings ends. */
function Decide({ m, teams }: { m: Row; teams: Row[] }) {
  const { t } = useI18n(); const { run, pending } = useAction(); const [open, setOpen] = useState(false); const [how, setHow] = useState('walkover'); const [winner, setWinner] = useState('')
  const finish = () => run(() => setResult(m.id, how === 'abandoned' ? { status: 'abandoned', type: 'no_result' } : { status: 'completed', winner, type: 'walkover' }), { onSuccess: () => setOpen(false) })
  return (
    <Dialog stadium open={open} onOpenChange={setOpen} title={t('অন্যভাবে শেষ', 'End another way')} trigger={<Button variant="outline">{t('ওয়াকওভার / পরিত্যক্ত', 'Walkover / abandoned')}</Button>}>
      <div className="grid gap-4">
        <Field label={t('কীভাবে শেষ হলো', 'How it ended')}>{(p) => <Select {...p} value={how} onChange={(e) => setHow(e.target.value)}><option value="walkover">{t('ওয়াকওভার', 'Walkover')}</option><option value="abandoned">{t('পরিত্যক্ত, ফল নেই', 'Abandoned, no result')}</option></Select>}</Field>
        {how === 'walkover' && <Pick text={t('বিজয়ী দল', 'Winner')} list={teams} value={winner} onChange={setWinner} />}
        <p className="text-muted-foreground">{t('রান বা উইকেটের ফল ইনিংস শেষ হলে নিজে থেকে হয়।', 'Results by runs or wickets are worked out when the innings ends.')}</p>
        <Button variant="danger" loading={pending} disabled={how === 'walkover' && !winner} onClick={finish}>{t('ফল নিশ্চিত করুন', 'Confirm result')}</Button>
      </div>
    </Dialog>
  )
}
