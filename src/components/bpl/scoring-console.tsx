'use client'
import { useCallback, useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeftRight, Check as Tick, CloudOff, Loader2, Lock, TriangleAlert, Undo2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Select } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import { applyBall, applyCrease, isComplete, type Live } from '@/lib/bpl/engine'
import { EMPTY, createOutbox, pendingEntries, type Entry } from '@/lib/bpl/outbox'
import { rateOf, scorecard } from '@/lib/bpl/scorecard'
import { bplResult, sideName, versus } from '@/lib/bpl/text'
import { OPTIONS } from '@/lib/labels'
import { cn, type Row } from '@/lib/utils'
import { bplApi } from './client'
import { FormDialog, ReasonButton, Text } from './forms'
import { LockButton } from './match-tools'
import { storePage } from './offline'
import { BallMark, Overs, Scorecards } from './scorecards'

type Data = { match: Row; innings: Row[]; balls: Row[]; players: Row[] }
const read = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string> }
const Box = ({ title, children }: { title?: string; children: ReactNode }) => <section className="rounded-lg border bg-card p-4 sm:p-5">{title && <h2 className="mb-4 text-xl">{title}</h2>}{children}</section>
const none = () => EMPTY

function Pick({ name, text, list, value, optional, empty }: { name: string; text: string; list: Row[]; value?: string | null; optional?: boolean; empty?: string }) {
  const { t, f } = useI18n()
  return <Field label={text} required={!optional}>{(p) => <Select {...p} name={name} required={!optional} defaultValue={value ?? ''}><option value="">{empty ?? t('বাছাই করুন', 'Choose')}</option>{list.map((x) => <option key={x.id} value={x.id}>{x.jersey_no != null && `${f.num(x.jersey_no)}. `}{f.pick(x)}</option>)}</Select>}</Field>
}

export function BplScoringConsole({ data, level, auto, autoEnd, dls }: { data: Data; level: 'manage' | 'primary' | 'read_only'; auto: boolean; autoEnd: boolean; dls: boolean }) {
  const { t, f } = useI18n(); const router = useRouter(); const { run, pending } = useAction(); const { match: m, players } = data; const base = `/api/scorer/matches/${m.id}`
  const [box] = useState(() => createOutbox({
    key: `bpl-outbox-${m.id}`, storage: typeof window === 'undefined' ? undefined : window.localStorage,
    send: (e) => bplApi('POST', `${base}/${e.path}`, e.body), onSent: () => router.refresh(), onDropped: (error) => toast.error(error),
  }))
  useEffect(() => { const online = () => box.retry(); box.start(); window.addEventListener('online', online); return () => { box.stop(); window.removeEventListener('online', online) } }, [box])
  const queue = useSyncExternalStore(box.subscribe, box.get, none)

  const last = data.innings.at(-1); const own = last ? data.balls.filter((b) => b.innings_id === last.id) : []; const fresh = pendingEntries(queue.entries, own, last?.bowler_id ?? null)
  const live: Live | null = last ? fresh.reduce<Live>((s, e) => (e.path === 'balls' ? applyBall(s, e.body, auto, autoEnd) : applyCrease(s, e.body)), { innings: last, balls: own }) : null
  const innings = live ? [...data.innings.slice(0, -1), live.innings] : data.innings; const balls = live ? [...data.balls.filter((b) => b.innings_id !== live.innings.id), ...live.balls] : data.balls
  const waiting = queue.entries.filter((e) => !e.done).length
  const saved = data.balls.length
  useEffect(() => { if (waiting) return; const timer = setTimeout(storePage, 4000); return () => clearTimeout(timer) }, [waiting, saved, m.status, last?.bowler_id])
  const add = useCallback((path: Entry['path'], body: Row) => { const id = crypto.randomUUID(); box.add({ id, path, body: path === 'balls' ? { ...body, client_uuid: id } : body }) }, [box])
  const call = (path: string, body: object, success?: string) => run(async () => { const r = await bplApi('POST', path.startsWith('matches/') ? path : `${base}/${path}`, body); if (r.ok) box.forget(); return r }, { success })

  const manager = level === 'manage'; const writer = level !== 'read_only' && !m.is_locked; const teams = (['a', 'b'] as const).map((s) => ({ id: m[`team_${s}_id`] as string, name_bn: sideName(m, s, f, t), name_en: sideName(m, s, f, t) }) as Row)
  const i = live?.innings; const done = m.status === 'completed' || m.status === 'locked'; const correct = manager && writer && !waiting
  return (
    <div className="stadium grid grid-cols-1 gap-4 rounded-lg p-3 sm:p-5">
      <header className="grid grid-cols-1 gap-2">
        <h1 className="sr-only">{versus(m, f, t)}</h1>
        {(['a', 'b'] as const).map((s) => { const x = innings.find((y) => y.batting_team_id && y.batting_team_id === m[`team_${s}_id`]); return (
          <div key={s} className="flex items-baseline justify-between gap-3"><p className="truncate font-display text-2xl font-bold">{sideName(m, s, f, t)}</p><p className="tnum whitespace-nowrap text-3xl font-extrabold">{x ? <>{f.num(x.total_runs)}/{f.num(x.wickets)} <span className="text-lg font-medium text-muted-foreground">({f.overs(x.legal_balls)}/{f.num(x.overs_limit)})</span></> : '—'}</p></div>) })}
        {!!bplResult(m, f, t) && (done || !i) && <p className="font-semibold text-gold">{bplResult(m, f, t)}</p>}
        {i?.target && !i.is_closed && <p className="font-semibold text-gold">{t(`জয়ের জন্য ${f.num(i.overs_limit * 6 - i.legal_balls)} বলে ${f.num(i.target - i.total_runs)} রান দরকার`, `Need ${i.target - i.total_runs} from ${i.overs_limit * 6 - i.legal_balls} balls`)}</p>}
      </header>

      {writer && m.status === 'live' && <Status queue={queue} waiting={waiting} retry={box.retry} discard={() => { box.discard(); router.refresh() }} />}
      {m.is_locked && <p className="flex items-start gap-3 rounded-lg bg-[#d90429] p-4 font-semibold text-white" role="status"><Lock className="mt-1 size-5 shrink-0" aria-hidden />{manager ? t('ম্যাচটি লক করা। স্কোর বদলাতে আগে আনলক করুন।', 'This match is locked. Unlock it to change the score.') : t('ম্যাচটি লক করা। BPL অ্যাডমিন আনলক করলে স্কোর দেওয়া যাবে।', 'This match is locked. Scoring opens again once a BPL Admin unlocks it.')}</p>}
      {level === 'read_only' && <p className="text-muted-foreground">{t('আপনি এই ম্যাচ শুধু দেখতে পারবেন।', 'You can only view this match.')}</p>}

      {writer && m.status === 'scheduled' && (!m.team_a_id || !m.team_b_id ? <Box><p>{t('দুই দল ঠিক না হওয়া পর্যন্ত ম্যাচ শুরু করা যাবে না।', 'Both teams must be decided before the match can start.')}</p></Box> : (
        <Box title={t('টস', 'Toss')}><form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => call('start', read(e))}><Pick name="winner_team_id" text={t('টস জিতেছে', 'Toss won by')} list={teams} /><Field label={t('সিদ্ধান্ত', 'Chose to')}>{(p) => <Select {...p} name="decision"><option value="bat">{t('ব্যাটিং', 'Bat')}</option><option value="bowl">{t('বোলিং', 'Bowl')}</option></Select>}</Field><Button type="submit" size="lg" loading={pending} className="sm:col-span-2">{t('ম্যাচ লাইভ করুন', 'Go live')}</Button></form></Box>))}
      {writer && m.status === 'live' && (!i || (i.is_closed && i.number === 1)
        ? waiting ? <Box><p>{t('ইনিংস শেষ। শেষ বলগুলো পাঠানো হলে দ্বিতীয় ইনিংস শুরু করা যাবে।', 'The innings is over. The second innings can start once the last balls are sent.')}</p></Box> : <InningsForm m={m} players={players} last={i} teams={teams} pending={pending} start={(v) => call('innings', v)} />
        : i.is_closed ? <Box><p>{t('দ্বিতীয় ইনিংস শেষ। ফল হিসাব হচ্ছে।', 'The second innings is over. Working out the result.')}</p></Box>
          : !autoEnd && isComplete(i) ? <Box title={t('ইনিংস সম্পূর্ণ', 'Innings complete')}><p>{t('সব ওভার, উইকেট বা লক্ষ্য শেষ। নিচে “ইনিংস শেষ” চাপুন, অথবা ভুল হলে শেষ বল বাতিল করুন।', 'The overs, wickets or target are done. Press “End innings” below, or undo the last ball if it was a mistake.')}</p></Box>
          : <Pad i={i} balls={live!.balls} players={players} add={add} />)}

      {writer && (m.status === 'live' || (m.status === 'completed' && !!data.balls.length)) && !!i && (
        <div className="flex flex-wrap gap-2 border-t pt-4">
          <ReasonButton stadium size="md" disabled={!!waiting || pending} title={live!.balls.length ? t('শেষ বল বাতিল করবেন?', 'Undo the last ball?') : t('দ্বিতীয় ইনিংস বাতিল করবেন?', 'Remove the second innings?')} body={done ? t('ফল মুছে ম্যাচ আবার লাইভ হবে।', 'The result is removed and the match goes live again.') : live!.balls.length ? t('বলটি অডিটে থেকে যাবে।', 'The ball stays in the audit trail.') : undefined} confirm={t('বাতিল করুন', 'Undo')} quick={[t('ভুল বোতাম চেপেছি', 'Wrong button pressed'), t('আম্পায়ার সিদ্ধান্ত বদলেছেন', 'The umpire changed the call')]} success={t('বাতিল হয়েছে', 'Undone')} send={async (reason) => { const r = await bplApi('POST', `${base}/undo`, { reason }); if (r.ok) box.forget(); return r }}><Undo2 aria-hidden />{live!.balls.length || i.number === 1 ? t('শেষ বল বাতিল', 'Undo ball') : t('ইনিংস বাতিল', 'Remove innings')}</ReasonButton>
          {m.status === 'live' && !i.is_closed && <><CreaseDialog i={i} balls={live!.balls} players={players} disabled={!!waiting} save={(v) => bplApi('POST', `${base}/crease`, v).then((r) => { if (r.ok) box.forget(); return r })} />
            <ReasonButton stadium size="md" disabled={!!waiting} title={t('ইনিংস শেষ করবেন?', 'End the innings?')} body={i.number === 1 ? t('এরপর দ্বিতীয় ইনিংস শুরু হবে।', 'The second innings starts next.') : t('বর্তমান স্কোর অনুযায়ী ম্যাচের ফল ঠিক হবে।', 'The match result is decided on the current score.')} confirm={t('ইনিংস শেষ', 'End innings')} quick={[t('ইনিংস ঘোষণা', 'Declared'), t('আর ব্যাটার নেই', 'No batters left'), t('বৃষ্টি', 'Rain')]} success={t('ইনিংস শেষ হয়েছে', 'Innings ended')} send={async (reason) => { const r = await bplApi('POST', `${base}/end-innings`, { reason }); if (r.ok) box.forget(); return r }}>{t('ইনিংস শেষ', 'End innings')}</ReasonButton>
            {manager && dls && i.number === 2 && <FormDialog stadium danger title={t('সংশোধিত লক্ষ্য', 'Revised target')} description={t('আম্পায়ারের DLS শিট থেকে লিখুন।', 'Copy it from the umpires’ DLS sheet.')} submit={t('লক্ষ্য বদলান', 'Change target')} success={t('লক্ষ্য বদলানো হয়েছে', 'Target changed')} disabled={!!waiting} send={async (v) => { const r = await bplApi('POST', `matches/${m.id}/target`, v); if (r.ok) box.forget(); return r }} trigger={<Button variant="outline">{t('সংশোধিত লক্ষ্য', 'Revised target')}</Button>}><Text name="target" label={t('নতুন লক্ষ্য (রান)', 'New target (runs)')} type="number" min={1} max={999} required value={i.target} /><Text name="overs" label={t('মোট ওভার', 'Total overs')} type="number" min={1} max={50} required value={i.overs_limit} /><Text name="reason" label={t('কারণ', 'Reason')} required minLength={5} maxLength={300} className="sm:col-span-2" /></FormDialog>}</>}
        </div>)}
      {manager && (m.status === 'live' || m.is_locked) && <div className="flex flex-wrap gap-2"><LockButton match={m} /></div>}

      <Scorecards innings={innings} balls={balls} players={players} m={m} />
      <Overs innings={innings} balls={balls} players={players} correct={correct} />
    </div>
  )
}

function Status({ queue, waiting, retry, discard }: { queue: typeof EMPTY; waiting: number; retry: () => void; discard: () => void }) {
  const { t, f } = useI18n(); const row = 'flex items-center gap-2 rounded-md [&_svg]:shrink-0 px-3 py-2 text-[0.98rem]'
  if (queue.refused) return <div role="alert" className="grid gap-3 rounded-lg border-2 border-[#d90429] p-4"><p className="flex gap-2 font-semibold"><TriangleAlert className="mt-1 size-5 shrink-0" aria-hidden />{t(`${f.num(waiting)}টি বল সার্ভার নেয়নি: ${queue.refused}`, `${waiting} entries were not accepted: ${queue.refused}`)}</p><div className="flex flex-wrap gap-2"><Button size="sm" onClick={retry}>{t('আবার পাঠান', 'Send again')}</Button><Button size="sm" variant="danger" onClick={discard}>{t(`${f.num(waiting)}টি বাদ দিন`, `Discard ${waiting}`)}</Button></div></div>
  if (queue.offline) return <p role="status" className={cn(row, 'bg-gold font-semibold text-[#10231a]')}><CloudOff className="size-5" aria-hidden />{t(`ইন্টারনেট নেই। স্কোর দিয়ে যান, ${f.num(waiting)}টি এই ফোনে জমা আছে।`, `No connection. Keep scoring, ${waiting} entries are kept on this phone.`)}</p>
  return <p role="status" className={cn(row, 'px-0 text-muted-foreground')}>{waiting ? <><Loader2 className="size-4 animate-spin" aria-hidden />{t(`${f.num(waiting)}টি পাঠানো হচ্ছে`, `Sending ${waiting}`)}</> : <><Tick className="size-4" aria-hidden />{t('সব বল সংরক্ষিত', 'Every ball is saved')}</>}</p>
}

function InningsForm({ m, players, last, teams, pending, start }: { m: Row; players: Row[]; last?: Row; teams: Row[]; pending: boolean; start: (v: Row) => void }) {
  const { t, f } = useI18n(); const toss = m.toss_info_json as Row | null; const other = (id: string) => (id === m.team_a_id ? m.team_b_id : m.team_a_id) as string
  const batting = last ? last.bowling_team_id as string : toss ? (toss.decision === 'bat' ? toss.winner_team_id : other(toss.winner_team_id)) as string : m.team_a_id as string
  const [s, setS] = useState(''); const bat = players.filter((p) => p.team_id === batting); const bowl = players.filter((p) => p.team_id === other(batting))
  if (bat.length < 2 || bowl.length < 2) return <Box><p>{t('দুই দলের স্কোয়াডে কমপক্ষে ২ জন খেলোয়াড় লাগবে। “দল” পাতা থেকে যোগ করুন।', 'Each squad needs at least 2 players. Add them on the “Teams” page.')}</p></Box>
  return (
    <Box title={last ? t(`দ্বিতীয় ইনিংস, লক্ষ্য ${f.num(last.total_runs + 1)}`, `Second innings, target ${last.total_runs + 1}`) : t('প্রথম ইনিংস', 'First innings')}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => start({ ...read(e), batting_team_id: batting })}>
        <p className="self-end font-display text-xl font-bold">{t('ব্যাটিং', 'Batting')}: {f.pick(teams.find((x) => x.id === batting))}</p><Pick name="bowler_id" text={t('প্রথম বোলার', 'Opening bowler')} list={bowl} />
        <Field label={t('স্ট্রাইকার', 'Striker')} required>{(p) => <Select {...p} name="striker_id" required value={s} onChange={(e) => setS(e.target.value)}><option value="">{t('বাছাই করুন', 'Choose')}</option>{bat.map((x) => <option key={x.id} value={x.id}>{f.pick(x)}</option>)}</Select>}</Field>
        <Pick key={s} name="non_striker_id" text={t('নন-স্ট্রাইকার', 'Non-striker')} list={bat.filter((x) => x.id !== s)} />
        <Button type="submit" size="lg" loading={pending} className="sm:col-span-2">{t('ইনিংস শুরু', 'Start innings')}</Button>
      </form>
    </Box>
  )
}

/** One tap per ball. Extras are a mode; wickets open a short form. Works without a connection. */
function Pad({ i, balls, players, add }: { i: Row; balls: Row[]; players: Row[]; add: (path: Entry['path'], body: Row) => void }) {
  const { t, f } = useI18n(); const [extra, setExtra] = useState<string | null>(null); const [wicket, setWicket] = useState(false); const who = (id: string | null) => f.pick(players.find((p) => p.id === id)) || '—'
  const last = balls.at(-1); const out = new Set(balls.map((b) => (b.wicket_type === 'retired_hurt' ? null : b.dismissed_id)).filter(Boolean)); const card = scorecard(i, balls)
  const bat = players.filter((p) => p.team_id === i.batting_team_id && !out.has(p.id)); const bowl = players.filter((p) => p.team_id === i.bowling_team_id)
  const overDone = !i.bowler_id && !!last; const over = balls.filter((b) => b.over_no === (overDone ? last.over_no : Math.floor(i.legal_balls / 6))); const figure = card.bowling.find((b) => b.player_id === i.bowler_id)
  const send = (b: Row) => { add('balls', b); setExtra(null); setWicket(false) }
  const tap = (n: number) => send(extra === null ? { runs: n } : extra === 'noball' ? { runs: n, extra_type: extra } : { runs: 0, extra_type: extra, extra_runs: n })
  const line = (id: string | null, on: boolean) => { const s = card.batting.find((b) => b.player_id === id); return <p className={cn('flex justify-between gap-3 py-1.5', on && 'font-bold')}><span className="truncate">{who(id)}{on && <span className="text-gold"> *<span className="sr-only">{t('স্ট্রাইকে', 'on strike')}</span></span>}</span><span className="tnum">{f.num(s?.runs ?? 0)} ({f.num(s?.balls ?? 0)})</span></p> }
  const modes: [string, string, string][] = [['wide', t('ওয়াইড', 'Wide'), t('ওয়াইডের সাথে দৌড়ে কত রান? শুধু ওয়াইড হলে ০ চাপুন।', 'Runs taken on the wide? Tap 0 for the wide only.')], ['noball', t('নো বল', 'No ball'), t('নো বলে ব্যাট থেকে কত রান? না হলে ০ চাপুন।', 'Runs off the bat on the no ball? Tap 0 for none.')], ['bye', t('বাই', 'Bye'), t('কত রান বাই?', 'How many byes?')], ['legbye', t('লেগ বাই', 'Leg bye'), t('কত রান লেগ বাই?', 'How many leg byes?')]]
  const missing = !i.striker_id || !i.non_striker_id || !i.bowler_id
  return (
    <>
      <Box>
        <div className="grid gap-x-8 sm:grid-cols-2">
          <div className="divide-y">{line(i.striker_id, true)}{line(i.non_striker_id, false)}</div>
          <div className="divide-y"><p className="flex justify-between gap-3 py-1.5"><span className="truncate">{who(i.bowler_id)}</span><span className="tnum">{f.num(figure?.wickets ?? 0)}/{f.num(figure?.runs ?? 0)} ({f.overs(figure?.balls ?? 0)})</span></p><p className="flex justify-between gap-3 py-1.5 text-muted-foreground"><span>{t('রান রেট', 'Run rate')} {f.num(rateOf(i.total_runs, i.legal_balls), 2)}</span>{i.target && <span>{t('দরকারি রেট', 'Required')} {f.num(rateOf(i.target - i.total_runs, i.overs_limit * 6 - i.legal_balls), 2)}</span>}</p></div>
        </div>
        <div className="mt-3 flex min-h-9 flex-wrap items-center gap-1.5 border-t pt-3"><span className="mr-1 text-muted-foreground">{t('এই ওভার', 'This over')}</span>{over.map((b) => <BallMark key={b.id} ball={b} />)}</div>
      </Box>
      {missing ? (
        <Box title={overDone ? t('ওভার শেষ, পরের বোলার', 'Over complete. Who bowls next?') : t('ক্রিজে কে?', 'Who is at the crease?')}>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { const v = read(e); const striker_id = i.striker_id ?? v.s; const non_striker_id = i.non_striker_id ?? v.n; if (i.striker_id && i.non_striker_id) add('end-over', { bowler_id: v.b }); else add('crease', { striker_id, non_striker_id, bowler_id: i.bowler_id ?? v.b }) }}>
            {!i.striker_id && <Pick name="s" text={t('স্ট্রাইকার', 'Striker')} list={bat.filter((p) => p.id !== i.non_striker_id)} />}{!i.non_striker_id && <Pick name="n" text={t('নন-স্ট্রাইকার', 'Non-striker')} list={bat.filter((p) => p.id !== i.striker_id)} />}{!i.bowler_id && <Pick name="b" text={t('বোলার', 'Bowler')} list={overDone ? bowl.filter((p) => p.id !== last.bowler_id) : bowl} />}
            <Button type="submit" size="lg" className="self-end">{t('খেলা চালান', 'Continue')}</Button>
          </form>
        </Box>
      ) : (
        <Box>
          <div role="group" aria-label={t('অতিরিক্ত', 'Extras')} className="mb-3 grid grid-cols-4 gap-2">{modes.map(([k, l]) => <Button key={k} variant={extra === k ? 'gold' : 'outline'} aria-pressed={extra === k} className="px-1" onClick={() => setExtra(extra === k ? null : k)}>{l}</Button>)}</div>
          {extra && <p className="mb-3 text-muted-foreground" aria-live="polite">{modes.find(([k]) => k === extra)![2]}</p>}
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {[0, 1, 2, 3, 4, 5, 6].map((n) => <button key={n} type="button" disabled={(n === 0 && (extra === 'bye' || extra === 'legbye')) || (n === 6 && extra !== null && extra !== 'noball')} onClick={() => tap(n)} className={cn('tnum min-h-16 rounded-lg text-3xl font-extrabold transition-transform active:translate-y-px disabled:opacity-35 sm:min-h-20', n === 6 ? 'bg-gold text-[#10231a]' : n === 4 ? 'bg-[#4fd07d] text-[#04170d]' : 'bg-muted hover:brightness-125')}>{f.num(n)}</button>)}
            <button type="button" disabled={extra === 'bye' || extra === 'legbye'} onClick={() => setWicket(true)} className="min-h-16 rounded-lg bg-[#d90429] font-display text-xl font-extrabold text-white transition-transform active:translate-y-px disabled:opacity-35 sm:min-h-20 sm:text-2xl">{t('আউট', 'OUT')}</button>
          </div>
          <Button variant="outline" className="mt-4" onClick={() => add('crease', { striker_id: i.non_striker_id, non_striker_id: i.striker_id, bowler_id: i.bowler_id })}><ArrowLeftRight aria-hidden />{t('স্ট্রাইক বদল', 'Swap strike')}</Button>
        </Box>
      )}
      <Dialog stadium open={wicket && !missing} onOpenChange={setWicket} title={t('উইকেট', 'Wicket')}><WicketForm i={i} extra={extra} who={who} bowl={bowl} bat={bat.filter((p) => p.id !== i.striker_id && p.id !== i.non_striker_id)} send={send} /></Dialog>
    </>
  )
}

function WicketForm({ i, extra, who, bowl, bat, send }: { i: Row; extra: string | null; who: (id: string) => string; bowl: Row[]; bat: Row[]; send: (b: Row) => void }) {
  const { t, f } = useI18n(); const kinds = OPTIONS.wicket.filter(([k]) => (extra === 'noball' ? ['run_out', 'other'].includes(k) : extra === 'wide' ? ['run_out', 'stumped', 'hit_wicket', 'other'].includes(k) : true)); const [kind, setKind] = useState<string>(kinds[0][0]); const retired = kind.startsWith('retired')
  return (
    <form className="grid gap-4" onSubmit={(e) => { const v = read(e); const runs = Number(v.runs ?? 0); send({ runs: extra === 'wide' ? 0 : runs, extra_type: retired ? 'dead' : extra, extra_runs: extra === 'wide' ? runs : 0, wicket_type: kind, dismissed_id: v.dismissed ?? i.striker_id, fielder_id: v.fielder ?? null, next_batter_id: v.next ?? null }) }}>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('কীভাবে আউট', 'How out')}>{kinds.map(([k, bn, en]) => <Button key={k} variant={kind === k ? 'gold' : 'outline'} aria-pressed={kind === k} className="px-1" onClick={() => setKind(k)}>{t(bn, en)}</Button>)}</div>
      {retired && <p className="text-muted-foreground">{kind === 'retired_hurt' ? t('বল গণনা হবে না, উইকেটও পড়বে না। ব্যাটার পরে ফিরতে পারবেন।', 'No ball and no wicket is counted. The batter may return later.') : t('বল গণনা হবে না, তবে উইকেট পড়বে।', 'No ball is counted, but a wicket falls.')}</p>}
      {(kind === 'run_out' || kind === 'other' || retired) && <div className="grid grid-cols-2 gap-4"><Field label={t('কে আউট', 'Who is out')}>{(p) => <Select {...p} name="dismissed"><option value={i.striker_id}>{who(i.striker_id)}</option><option value={i.non_striker_id}>{who(i.non_striker_id)}</option></Select>}</Field>{!retired && <Field label={t('সম্পূর্ণ রান', 'Runs completed')}>{(p) => <Select {...p} name="runs">{[0, 1, 2, 3].map((n) => <option key={n} value={n}>{f.num(n)}</option>)}</Select>}</Field>}</div>}
      {['caught', 'run_out', 'stumped'].includes(kind) && <Pick name="fielder" text={kind === 'caught' ? t('ক্যাচ নিয়েছেন', 'Caught by') : t('ফিল্ডার', 'Fielder')} list={bowl} optional empty={t('নির্দিষ্ট নয়', 'Not recorded')} />}
      {(kind === 'retired_hurt' || i.wickets + 1 < i.max_wickets) && (bat.length ? <Pick name="next" text={t('পরের ব্যাটার', 'Next batter')} list={bat} /> : <p className="text-muted-foreground">{t('স্কোয়াডে আর ব্যাটার নেই। উইকেটের পর “ইনিংস শেষ” দিন।', 'The squad has no batters left. End the innings after this wicket.')}</p>)}
      <Button type="submit" variant="danger" size="lg">{t('উইকেট নিশ্চিত করুন', 'Confirm wicket')}</Button>
    </form>
  )
}

/** For a retired batter, or when the wrong player was chosen. */
function CreaseDialog({ i, balls, players, disabled, save }: { i: Row; balls: Row[]; players: Row[]; disabled: boolean; save: (v: Row) => ReturnType<typeof bplApi> }) {
  const { t } = useI18n(); const out = new Set(balls.map((b) => (b.wicket_type === 'retired_hurt' ? null : b.dismissed_id)).filter(Boolean)); const bat = players.filter((p) => p.team_id === i.batting_team_id && !out.has(p.id)); const bowl = players.filter((p) => p.team_id === i.bowling_team_id)
  return (
    <FormDialog stadium title={t('ব্যাটার ও বোলার বদলান', 'Change batters and bowler')} description={t('আহত হয়ে উঠে গেলে বা ভুল নাম দিলে। আগের বল বদলাবে না।', 'For a retired batter or a wrong name. Earlier balls stay as they are.')} submit={t('বদলান', 'Change')} success={t('বদলানো হয়েছে', 'Changed')} send={save} disabled={disabled} trigger={<Button variant="outline" disabled={disabled}><Users aria-hidden />{t('খেলোয়াড় বদল', 'Change players')}</Button>}>
      <Pick name="striker_id" text={t('স্ট্রাইকার', 'Striker')} list={bat} value={i.striker_id} /><Pick name="non_striker_id" text={t('নন-স্ট্রাইকার', 'Non-striker')} list={bat} value={i.non_striker_id} /><Pick name="bowler_id" text={t('বোলার', 'Bowler')} list={bowl} value={i.bowler_id} />
    </FormDialog>
  )
}
