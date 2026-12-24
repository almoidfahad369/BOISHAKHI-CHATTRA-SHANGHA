'use client'
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { CircleDot, Pause, Play, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { bplApi } from '@/components/bpl/client'
import { FormDialog, ReasonButton } from '@/components/bpl/forms'
import { storePage } from '@/components/bpl/offline'
import { LockedNote, SyncStatus } from '@/components/bpl/sync-status'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import { EMPTY, createOutbox } from '@/lib/bpl/outbox'
import { elapsed, pointAway, project } from '@/lib/live/project'
import type { LiveEvent, LivePlayer, LiveView, Side } from '@/lib/live/view'
import { cn, type Row } from '@/lib/utils'
import { LockMatch } from './admin-tools'
import { Clock } from './clock'
import { SIDES, eventText, isOn, lineText, phaseText, say, teamOf } from './text'

type Add = (e: { kind: string; side?: Side; player?: string; other?: string; value?: number; period?: number; minute?: number }) => void
type Level = 'manage' | 'primary' | 'read_only'
const Box = ({ title, children }: { title?: string; children: ReactNode }) => <section className="rounded-lg border bg-card p-4 sm:p-5">{title && <h2 className="mb-4 text-xl">{title}</h2>}{children}</section>
const none = () => EMPTY

/** Scoring for football, badminton and the general sports. Every tap shows at once and is kept on the phone until the server has it. */
export function EventConsole({ view, saved, level, locked }: { view: LiveView; saved: string[]; level: Level; locked: boolean }) {
  const { t, f } = useI18n(); const router = useRouter(); const { run, pending } = useAction(); const base = `/api/scorer/matches/${view.id}`
  const [box] = useState(() => createOutbox({ key: `match-outbox-${view.id}`, storage: typeof window === 'undefined' ? undefined : window.localStorage, send: (e) => bplApi('POST', `${base}/${e.path}`, e.body), onSent: () => router.refresh(), onDropped: (error) => toast.error(error) }))
  useEffect(() => { const online = () => box.retry(); box.start(); window.addEventListener('online', online); return () => { box.stop(); window.removeEventListener('online', online) } }, [box])
  const queue = useSyncExternalStore(box.subscribe, box.get, none); const waiting = queue.entries.filter((e) => !e.done).length
  const have = new Set(saved); const side = (id: unknown): Side | null => (id && id === view.a?.id ? 'a' : id && id === view.b?.id ? 'b' : null)
  const fresh = queue.entries.filter((e) => !have.has(e.id)).map((e, n): LiveEvent => ({ id: 1e12 + n, kind: e.body.kind, side: side(e.body.team_id), player: e.body.player_id ?? null, other: e.body.assist_id ?? null, minute: e.body.minute ?? 0, period: e.body.period ?? 1, value: e.body.value ?? 1, at: e.body.at }))
  const events = [...view.events, ...fresh]; const m: LiveView = fresh.length ? { ...view, ...project(view, events), events } : view
  useEffect(() => { if (waiting) return; const timer = setTimeout(() => storePage('/admin/scoring'), 4000); return () => clearTimeout(timer) }, [waiting, saved.length, view.status])

  const add: Add = (e) => {
    const id = crypto.randomUUID(); const now = Date.now()
    const minute = e.minute ?? (view.engine === 'football' ? Math.min(130, Math.floor(elapsed(m.clock, now) / 60) + 1) : undefined)
    box.add({ id, path: 'events', body: { client_uuid: id, kind: e.kind, at: new Date(now).toISOString(), ...(e.side ? { team_id: view[e.side]?.id } : {}), ...(e.player ? { player_id: e.player } : {}), ...(e.other ? { assist_id: e.other } : {}), ...(e.value ? { value: e.value } : {}), ...(e.period ? { period: e.period } : {}), ...(minute === undefined ? {} : { minute }) } })
  }
  const call = async (path: string, body: object) => { const r = await bplApi('POST', `${base}/${path}`, body); if (r.ok) box.forget(); return r }
  const writer = level !== 'read_only' && !locked; const on = isOn(view); const last = events.at(-1)
  return (
    <div className="stadium grid grid-cols-1 gap-4 rounded-lg p-3 sm:p-5">
      <Head m={m} />
      {writer && on && <SyncStatus queue={queue} waiting={waiting} retry={box.retry} discard={() => { box.discard(); router.refresh() }} />}
      {locked && <LockedNote manager={level === 'manage'} />}
      {level === 'read_only' && <p className="text-muted-foreground">{t('আপনি এই ম্যাচ শুধু দেখতে পারবেন।', 'You can only view this match.')}</p>}

      {writer && view.status === 'scheduled' && <Box>{view.a && view.b ? <Button size="lg" className="w-full" loading={pending} onClick={() => run(() => call('start', {}))}>{t('ম্যাচ লাইভ করুন', 'Go live')}</Button> : <p>{t('দুই দল ঠিক না হওয়া পর্যন্ত ম্যাচ শুরু করা যাবে না।', 'Both teams must be decided before the match can start.')}</p>}</Box>}
      {writer && on && (view.engine === 'football' ? <Football m={m} add={add} /> : view.engine === 'badminton' ? <Badminton m={m} add={add} /> : <General m={m} add={add} />)}

      {writer && (on || view.status === 'scheduled' || (view.status === 'completed' && !!events.length)) && !!view.a && !!view.b && <div className="flex flex-wrap gap-2 border-t pt-4">
        {on && (m.phase === 'over' || (view.engine === 'generic' && m.phase === 'break')) && <Finish m={m} disabled={!!waiting} send={(v) => call('result', v)} />}
        {!!last && <ReasonButton stadium size="md" disabled={!!waiting || pending} title={t('শেষ ঘটনা বাতিল করবেন?', 'Undo the last event?')} body={`${eventText(last, m, m.players, f, t)}${view.status === 'completed' ? t('। ম্যাচ আবার লাইভ হবে।', '. The match goes live again.') : t('। রেকর্ড অডিটে থাকবে।', '. It stays in the audit trail.')}`} confirm={t('বাতিল করুন', 'Undo')} quick={[t('ভুল বোতাম চেপেছি', 'Wrong button pressed'), t('রেফারি সিদ্ধান্ত বদলেছেন', 'The referee changed the call')]} success={t('বাতিল হয়েছে', 'Undone')} send={(reason) => call('undo', { reason })}><Undo2 aria-hidden />{t('শেষ ঘটনা বাতিল', 'Undo last event')}</ReasonButton>}
        {view.status !== 'completed' && <Decide m={m} disabled={!!waiting} send={(v) => call('result', v)} />}
      </div>}
      {level === 'manage' && view.status !== 'scheduled' && <div><LockMatch id={view.id} locked={locked} /></div>}
      {!!events.length && <Box title={t('যা ঘটেছে', 'What happened')}><ol className="divide-y">{[...events].reverse().slice(0, 12).map((e) => <li key={e.id} className="flex gap-3 py-2">{view.engine === 'football' && <span className="tnum w-10 shrink-0 text-muted-foreground">{f.num(e.minute)}′</span>}<span>{eventText(e, m, m.players, f, t)}</span></li>)}</ol></Box>}
    </div>
  )
}

function Head({ m }: { m: LiveView }) {
  const { t, f } = useI18n(); const cell = m.engine === 'badminton' && isOn(m); const flag = pointAway(m); const shots = m.state.shootout as { a: number; b: number } | undefined
  return (
    <header>
      <h1 className="sr-only">{`${teamOf(m, 'a', f, t)} ${t('বনাম', 'v')} ${teamOf(m, 'b', f, t)}`}</h1>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1"><p className="font-semibold text-gold">{phaseText(m, f, t)}</p><Clock match={m} className="tnum text-3xl font-extrabold" /></div>
      <div className="mt-2 grid gap-1.5">{SIDES.map((s) => <div key={s} className="flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2 font-display text-2xl font-bold"><span className="truncate">{teamOf(m, s, f, t)}</span>{m.engine === 'badminton' && m.state.server === m[s]?.id && <CircleDot className="size-5 shrink-0 text-gold" aria-label={t('সার্ভ করছে', 'Serving')} />}</p>
        <p className="tnum flex shrink-0 items-baseline gap-4 text-4xl font-extrabold">{cell && <span className="text-xl text-muted-foreground">{f.num(m.score[s])}</span>}{f.num(cell ? m.state[s] ?? 0 : m.score[s])}{shots && <span className="text-xl text-gold">({f.num(shots[s])})</span>}</p></div>)}</div>
      {!!m.sets.length && m.engine !== 'football' && <p className="tnum mt-2 text-muted-foreground">{m.sets.map((x) => `${f.num(x.a)}–${f.num(x.b)}`).join('  ')}</p>}
      {flag && <p className="mt-2 font-semibold text-gold">{flag.match ? t(`ম্যাচ পয়েন্ট: ${teamOf(m, flag.side, f, t)}`, `Match point: ${teamOf(m, flag.side, f, t)}`) : t(`গেম পয়েন্ট: ${teamOf(m, flag.side, f, t)}`, `Game point: ${teamOf(m, flag.side, f, t)}`)}</p>}
      {!!lineText(m, f, t) && !isOn(m) && <p className="mt-2 font-semibold text-gold">{lineText(m, f, t)}</p>}
    </header>
  )
}

const SHOW = ['goal', 'penalty', 'penalty_missed', 'own_goal', 'yellow', 'red', 'substitution'] as const
type Kind = (typeof SHOW)[number]
function Football({ m, add }: { m: LiveView; add: Add }) {
  const { t, f } = useI18n(); const [form, setForm] = useState<{ side: Side; kind: Kind } | null>(null); const open = m.phase === 'playing'; const shootout = m.phase === 'penalties'
  const names: Record<Kind, string> = { goal: t('গোল', 'Goal'), penalty: t('পেনাল্টি গোল', 'Penalty goal'), own_goal: t('আত্মঘাতী', 'Own goal'), penalty_missed: t('পেনাল্টি মিস', 'Penalty missed'), yellow: t('হলুদ কার্ড', 'Yellow card'), red: t('লাল কার্ড', 'Red card'), substitution: t('খেলোয়াড় বদল', 'Substitution') }
  const next: [number, string][] = m.phase === 'not_started' ? [[1, t('প্রথমার্ধ শুরু', 'Start first half')]] : m.phase === 'break' ? [[m.period + 1, m.period === 1 ? t('দ্বিতীয়ার্ধ শুরু', 'Start second half') : t('অতিরিক্ত সময়, দ্বিতীয় ভাগ শুরু', 'Start extra time, second half')]]
    : m.phase === 'over' && m.score.a === m.score.b && m.period === 2 ? [[3, t('অতিরিক্ত সময় শুরু', 'Start extra time')], [5, t('টাইব্রেকার শুরু', 'Start the shoot-out')]] : m.phase === 'over' && m.score.a === m.score.b && m.period === 4 ? [[5, t('টাইব্রেকার শুরু', 'Start the shoot-out')]] : []
  const buttons = (side: Side) => { const kinds: Kind[] = shootout ? ['penalty', 'penalty_missed'] : open ? [...SHOW] : ['yellow', 'red', 'substitution']; return (
    <div key={side} className="rounded-lg border bg-card p-3"><h2 className="mb-3 truncate text-xl">{teamOf(m, side, f, t)}</h2>
      <div className="grid grid-cols-2 gap-2">{kinds.map((k, n) => <button key={k} type="button" onClick={() => setForm({ side, kind: k })} className={cn('min-h-12 rounded-md px-2 font-semibold transition-transform active:translate-y-px', n === 0 && (open || shootout) ? cn('bg-gold font-display text-2xl font-extrabold text-[#10231a]', !shootout && 'col-span-2 min-h-18') : k === 'yellow' ? 'bg-[#f5c518] text-[#10231a]' : k === 'red' ? 'bg-[#d90429] text-white' : 'bg-muted hover:brightness-125', (k === 'substitution' || k === 'own_goal') && 'col-span-2')}>{names[k]}</button>)}</div></div>) }
  return (
    <>
      {!!next.length && <Box><div className="grid gap-2 sm:auto-cols-fr sm:grid-flow-col">{next.map(([period, text]) => <Button key={period} size="lg" onClick={() => add({ kind: 'period_start', period })}><Play aria-hidden />{text}</Button>)}</div></Box>}
      {m.phase !== 'not_started' && m.phase !== 'over' && <div className="grid grid-cols-2 gap-3">{SIDES.map(buttons)}</div>}
      {(open || shootout) && <div className="flex flex-wrap items-end gap-2">
        {open && (m.clock.startedAt ? <Button variant="outline" onClick={() => add({ kind: 'clock_pause' })}><Pause aria-hidden />{t('ঘড়ি থামান', 'Stop the clock')}</Button> : <Button variant="gold" onClick={() => add({ kind: 'clock_resume' })}><Play aria-hidden />{t('ঘড়ি চালান', 'Restart the clock')}</Button>)}
        {open && <Field label={t('অতিরিক্ত মিনিট', 'Minutes added')}>{(p) => <Select {...p} value={m.clock.stoppage || ''} onChange={(e) => e.target.value && add({ kind: 'stoppage', value: Number(e.target.value) })}><option value="">{t('নেই', 'None')}</option>{Array.from({ length: 12 }, (_, n) => <option key={n} value={n + 1}>+{f.num(n + 1)}</option>)}</Select>}</Field>}
        <EndPeriod title={shootout ? t('টাইব্রেকার শেষ?', 'End the shoot-out?') : t('এই অর্ধ শেষ?', 'End this half?')} go={() => add({ kind: 'period_end' })}>{shootout ? t('টাইব্রেকার শেষ', 'End shoot-out') : t('অর্ধ শেষ', 'End half')}</EndPeriod>
      </div>}
      <Dialog stadium open={!!form} onOpenChange={(o) => !o && setForm(null)} title={form ? `${names[form.kind]}: ${teamOf(m, form.side, f, t)}` : ''}>{form && <PlayerPick m={m} side={form.side} kind={form.kind} send={(v) => { add({ kind: form.kind, side: form.side, ...v }); setForm(null) }} />}</Dialog>
    </>
  )
}

function EndPeriod({ title, go, children }: { title: string; go: () => void; children: ReactNode }) {
  const { t } = useI18n(); const [open, setOpen] = useState(false)
  return <Dialog stadium open={open} onOpenChange={setOpen} title={title} trigger={<Button variant="danger">{children}</Button>}><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setOpen(false)}>{t('ফিরে যান', 'Go back')}</Button><Button variant="danger" onClick={() => { go(); setOpen(false) }}>{t('হ্যাঁ, শেষ', 'Yes, end it')}</Button></div></Dialog>
}

/** Large name buttons. Football wants the scorer first; a goal can also be saved without a name. */
function PlayerPick({ m, side, kind, send }: { m: LiveView; side: Side; kind: Kind; send: (v: { player?: string; other?: string; minute?: number }) => void }) {
  const { t, f } = useI18n(); const squad = m.players.filter((p) => p.team === m[side]?.id); const [player, setPlayer] = useState(''); const [mate, setMate] = useState(''); const [minute, setMinute] = useState(''); const sub = kind === 'substitution'; const two = sub || kind === 'goal'
  const list = (value: string, set: (v: string) => void, skip: string) => <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto">{squad.filter((p) => p.id !== skip).map((p: LivePlayer) => <button key={p.id} type="button" aria-pressed={value === p.id} onClick={() => set(value === p.id ? '' : p.id)} className={cn('flex min-h-12 items-center gap-2 rounded-md border px-3 text-left font-semibold', value === p.id ? 'border-gold bg-gold text-[#10231a]' : 'bg-muted')}>{p.jersey !== null && <span className="tnum text-lg opacity-75">{f.num(p.jersey)}</span>}<span className="min-w-0 truncate">{say(p, f)}</span></button>)}</div>
  return (
    <div className="grid gap-4">
      <div><p className="mb-2 font-semibold">{sub ? t('কে নামছেন', 'Coming on') : t('খেলোয়াড়', 'Player')}</p>{squad.length ? list(player, setPlayer, two ? mate : '') : <p className="text-muted-foreground">{t('এই দলের খেলোয়াড় তালিকা নেই। নাম ছাড়াই দেওয়া যাবে।', 'This team has no player list. You can save without a name.')}</p>}</div>
      {two && !!squad.length && <div><p className="mb-2 font-semibold">{sub ? t('কে উঠছেন', 'Going off') : t('সহায়তা (থাকলে)', 'Assist (if any)')}</p>{list(mate, setMate, player)}</div>}
      <div className="max-w-44"><Field label={t('মিনিট', 'Minute')} hint={t('খালি রাখলে ঘড়ির সময়', 'Empty uses the clock')}>{(p) => <Input {...p} type="number" inputMode="numeric" min={0} max={130} value={minute} onChange={(e) => setMinute(e.target.value)} />}</Field></div>
      <Button size="lg" variant="gold" disabled={sub && (!player || !mate)} onClick={() => send({ player: player || undefined, other: mate || undefined, ...(minute === '' ? {} : { minute: Math.min(130, Math.max(0, Math.round(Number(minute)))) }) })}>{player || sub ? t('নিশ্চিত করুন', 'Confirm') : t('নাম ছাড়া নিশ্চিত করুন', 'Confirm without a name')}</Button>
    </div>
  )
}

function Badminton({ m, add }: { m: LiveView; add: Add }) {
  const { t, f } = useI18n(); const start = m.phase === 'not_started' && !m.state.server
  if (m.phase === 'over') return <Box><p>{t('খেলার ফল হয়ে গেছে। নিচে ফল নিশ্চিত করুন, অথবা শেষ পয়েন্ট বাতিল করুন।', 'The match is decided. Confirm the result below, or undo the last point.')}</p></Box>
  return (
    <>
      {start && <Box title={t('প্রথমে কে সার্ভ করবে?', 'Who serves first?')}><div className="grid grid-cols-2 gap-2">{SIDES.map((s) => <Button key={s} variant="outline" size="lg" onClick={() => add({ kind: 'server', side: s })}><span className="truncate">{teamOf(m, s, f, t)}</span></Button>)}</div></Box>}
      {m.phase === 'interval' && <p className="rounded-md bg-gold px-4 py-2.5 font-semibold text-[#10231a]" role="status">{t('ইন্টারভ্যাল: ৬০ সেকেন্ড বিরতি', 'Interval: a 60-second break')}</p>}
      {m.phase === 'game_break' && <p className="rounded-md bg-gold px-4 py-2.5 font-semibold text-[#10231a]" role="status">{t('গেম শেষ। কোর্ট বদল করে পরের গেম শুরু করুন।', 'Game over. Change ends and start the next game.')}</p>}
      {!start && <div className="grid grid-cols-2 gap-3">{SIDES.map((s) => { const serving = m.state.server === m[s]?.id; return (
        <button key={s} type="button" onClick={() => add({ kind: 'point', side: s })} style={{ borderColor: m[s]?.color }} className="grid min-h-60 content-center justify-items-center gap-2 rounded-lg border-4 bg-card px-2 py-6 transition-transform active:translate-y-0.5">
          <span className="line-clamp-2 font-display text-xl font-bold">{teamOf(m, s, f, t)}</span><span className="tnum text-7xl font-extrabold leading-none">{f.num(m.state[s] ?? 0)}</span><span className={cn('font-semibold', serving ? 'text-gold' : 'text-muted-foreground')}>{serving ? t('সার্ভ করছে', 'Serving') : t('পয়েন্ট দিতে চাপুন', 'Tap for a point')}</span></button>) })}</div>}
    </>
  )
}

function General({ m, add }: { m: LiveView; add: Add }) {
  const { t, f } = useI18n(); const open = m.phase === 'playing'
  return (
    <>
      {!open && <Box><Button size="lg" className="w-full" onClick={() => add({ kind: 'period_start', period: m.period + 1 })}><Play aria-hidden />{m.period ? t(`পর্ব ${f.num(m.period + 1)} শুরু`, `Start period ${m.period + 1}`) : t('খেলা শুরু', 'Start play')}</Button></Box>}
      {open && <div className="grid grid-cols-2 gap-3">{SIDES.map((s) => <div key={s} className="rounded-lg border bg-card p-3"><h2 className="truncate text-xl">{teamOf(m, s, f, t)}</h2>{m.rules.bySets && <p className="tnum text-4xl font-extrabold">{f.num(m.state[s] ?? 0)}</p>}
        <button type="button" onClick={() => add({ kind: 'point', side: s, value: 1 })} className="tnum mt-3 min-h-24 w-full rounded-md bg-gold text-4xl font-extrabold text-[#10231a] active:translate-y-px">+{f.num(1)}</button><div className="mt-2 grid grid-cols-2 gap-2">{[2, 3].map((n) => <button key={n} type="button" onClick={() => add({ kind: 'point', side: s, value: n })} className="tnum min-h-12 rounded-md bg-muted text-xl font-bold hover:brightness-125">+{f.num(n)}</button>)}</div></div>)}</div>}
      {open && <div><EndPeriod title={t('এই পর্ব শেষ?', 'End this period?')} go={() => add({ kind: 'period_end' })}>{t('পর্ব শেষ', 'End period')}</EndPeriod></div>}
    </>
  )
}

type Send = (v: Row) => ReturnType<typeof bplApi>
function PlayerOfMatch({ m }: { m: LiveView }) {
  const { t, f } = useI18n()
  return m.players.length ? <Field label={t('ম্যাচ সেরা', 'Player of the match')} className="sm:col-span-2">{(p) => <Select {...p} name="mom_player_id"><option value="">{t('এখন ঠিক হয়নি', 'Not decided yet')}</option>{m.players.map((x) => <option key={x.id} value={x.id}>{say(x, f)} ({teamOf(m, x.team === m.a?.id ? 'a' : 'b', f, t)})</option>)}</Select>}</Field> : null
}
function Finish({ m, send, disabled }: { m: LiveView; send: Send; disabled: boolean }) {
  const { t, f } = useI18n(); const s = m.score.a === m.score.b && m.state.shootout ? m.state.shootout as { a: number; b: number } : m.score; const w = s.a > s.b ? 'a' : s.b > s.a ? 'b' : null
  return <FormDialog stadium title={t('ম্যাচ শেষ করুন', 'Finish the match')} description={w ? t(`${f.num(s.a)}–${f.num(s.b)}, বিজয়ী ${teamOf(m, w, f, t)}`, `${s.a}–${s.b}, ${teamOf(m, w, f, t)} win`) : t(`${f.num(s.a)}–${f.num(s.b)}, ড্র`, `${s.a}–${s.b}, a draw`)} submit={t('ফল নিশ্চিত করুন', 'Confirm result')} success={t('ফল ঘোষণা হয়েছে', 'Result declared')} send={(v) => send({ type: 'score', ...v })} trigger={<Button disabled={disabled}>{t('ম্যাচ শেষ করুন', 'Finish match')}</Button>}><PlayerOfMatch m={m} /></FormDialog>
}
/** For a team that does not turn up, or a match that rain or a dispute stops. */
function Decide({ m, send, disabled }: { m: LiveView; send: Send; disabled: boolean }) {
  const { t, f } = useI18n(); const [how, setHow] = useState('walkover')
  return (
    <FormDialog stadium danger title={t('খেলা ছাড়া শেষ', 'End without play')} submit={t('নিশ্চিত করুন', 'Confirm')} success={t('ফল সংরক্ষিত হয়েছে', 'Result saved')} send={send} trigger={<Button variant="outline" disabled={disabled}>{t('ওয়াকওভার / পরিত্যক্ত', 'Walkover / abandoned')}</Button>}>
      <Field label={t('কীভাবে শেষ হলো', 'How it ended')} className="sm:col-span-2">{(p) => <Select {...p} name="type" value={how} onChange={(e) => setHow(e.target.value)}><option value="walkover">{t('ওয়াকওভার', 'Walkover')}</option><option value="abandoned">{t('পরিত্যক্ত, ফল নেই', 'Abandoned, no result')}</option></Select>}</Field>
      {how === 'walkover' && <Field label={t('বিজয়ী দল', 'Winner')} required className="sm:col-span-2">{(p) => <Select {...p} name="winner_team_id" required><option value="">{t('বাছাই করুন', 'Choose')}</option>{SIDES.map((s) => <option key={s} value={m[s]?.id}>{teamOf(m, s, f, t)}</option>)}</Select>}</Field>}
      <Field label={t('কারণ', 'Reason')} required hint={t('কমপক্ষে ৫ অক্ষর। অডিটে থাকবে।', 'At least 5 characters. Kept in the audit trail.')} className="sm:col-span-2">{(p) => <Input {...p} name="reason" required minLength={5} maxLength={300} />}</Field>
    </FormDialog>
  )
}
