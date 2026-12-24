'use client'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Maximize, QrCode, WifiOff } from 'lucide-react'
import { useI18n } from '@/components/i18n-provider'
import { TeamMark } from '@/components/ui/display'
import { rateOf } from '@/lib/bpl/scorecard'
import { mediaUrl } from '@/lib/env'
import type { LiveView, Side } from '@/lib/live/view'
import { cn } from '@/lib/utils'
import { Mark, Pop, Stage, sideOn, useScore } from './board'
import { Clock } from './clock'
import { Worm, outText } from './details'
import { SIDES, eventText, isOn, lineText, phaseText, playerOf, say, teamOf, versusOf } from './text'
import { useLive } from './use-live'

export type Preset = 'scoreboard' | 'broadcast' | 'minimal'
export type Sponsor = { id: string; name: string; logo_url: string | null }
export type TableRow = { team: string; bn: string; en: string; played: number; points: number; nrr: number | null; won: number }
const PRESETS: Preset[] = ['scoreboard', 'broadcast', 'minimal']
const u = (n: number) => `calc(var(--u) * ${n})`
const size = (n: number) => ({ fontSize: u(n) })
const EVERY = 12_000

/** The stadium screen. It fills any screen, wide or tall, and needs nobody at the keyboard. */
export function Display({ initial, sponsors, table, qr, preset: first, showQr, green }: { initial: LiveView; sponsors: Sponsor[]; table: TableRow[]; qr: string; preset: Preset; showQr: boolean; green: boolean }) {
  const { t, f } = useI18n(); const { m, linked, failed } = useLive(initial); const [preset, setPreset] = useState(first); const [code, setCode] = useState(showQr); const [awake, setAwake] = useState(true); const root = useRef<HTMLDivElement>(null)
  const full = useCallback(() => { if (document.fullscreenElement) void document.exitFullscreen(); else void root.current?.requestFullscreen?.().catch(() => undefined) }, [])
  // The address keeps the choice, so the screen comes back the same after a restart.
  const keep = (key: string, value: string | null) => { const url = new URL(window.location.href); if (value) url.searchParams.set(key, value); else url.searchParams.delete(key); window.history.replaceState(null, '', url) }
  const pick = useCallback((p: Preset) => { setPreset(p); keep('preset', p) }, []); const flip = useCallback(() => setCode((v) => { keep('qr', v ? null : '1'); return !v }), [])
  useEffect(() => {
    const press = (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(); if (k === 'f') full(); else if (k === 'q') flip(); else if (PRESETS[Number(k) - 1]) pick(PRESETS[Number(k) - 1]) }
    let timer = setTimeout(() => setAwake(false), 5000); const move = () => { setAwake(true); clearTimeout(timer); timer = setTimeout(() => setAwake(false), 5000) }
    let lock: WakeLockSentinel | undefined; const stay = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => { lock = l }).catch(() => undefined) }
    stay(); window.addEventListener('keydown', press); window.addEventListener('pointermove', move); window.addEventListener('pointerdown', move); document.addEventListener('visibilitychange', stay)
    return () => { clearTimeout(timer); void lock?.release(); window.removeEventListener('keydown', press); window.removeEventListener('pointermove', move); window.removeEventListener('pointerdown', move); document.removeEventListener('visibilitychange', stay) }
  }, [full, flip, pick])
  // A broadcast overlay has to let the video through.
  useEffect(() => { if (preset !== 'broadcast') return; const old = document.body.style.background; document.body.style.background = green ? '#00b140' : 'transparent'; return () => { document.body.style.background = old } }, [preset, green])
  const names: Record<Preset, string> = { scoreboard: t('স্কোরবোর্ড', 'Scoreboard'), broadcast: t('সম্প্রচার', 'Broadcast'), minimal: t('শুধু স্কোর', 'Minimal') }; const lost = failed || !linked
  return (
    <div ref={root} className={cn('board fixed inset-0 z-50 overflow-hidden font-sans leading-tight text-white', !awake && 'cursor-none', preset === 'broadcast' ? (green ? 'bg-[#00b140]' : 'bg-transparent') : 'bg-[radial-gradient(120%_90%_at_15%_0%,#0b6e2e,#06351a_45%,#04170d)]')}>
      <h1 className="sr-only">{versusOf(m, f, t)}</h1>
      {preset === 'scoreboard' ? <Full m={m} table={table} sponsors={sponsors} code={code} /> : preset === 'broadcast' ? <Lower m={m} sponsors={sponsors} /> : <Minimal m={m} />}
      <Burst m={m} />
      {code && <div className="absolute rounded-[calc(var(--u)*0.6)] bg-white text-center text-[#10231a]" style={{ right: u(2), bottom: preset === 'broadcast' ? u(16) : u(sponsors.length ? 8 : 3), padding: u(0.7) }}><img src={qr} alt={t('লাইভ পাতার কিউআর কোড', 'QR code of the live page')} style={{ width: u(10), height: u(10) }} /><p className="font-bold" style={size(1.1)}>{t('ফোনে দেখুন', 'Watch on your phone')}</p></div>}
      {lost && <p role="status" className="absolute flex items-center rounded-full bg-[#ffd166] font-bold text-[#10231a]" style={{ left: '50%', top: u(1.2), transform: 'translateX(-50%)', gap: u(0.6), padding: `${u(0.5)} ${u(1.4)}`, ...size(1.4) }}><WifiOff style={{ width: u(1.6), height: u(1.6) }} aria-hidden />{t('আবার সংযোগ হচ্ছে', 'Reconnecting')}</p>}
      <div className={cn('absolute bottom-3 left-1/2 flex -translate-x-1/2 flex-wrap items-center justify-center gap-1 rounded-lg bg-black/80 p-1.5 text-base transition-opacity duration-300 focus-within:opacity-100', awake ? 'opacity-100' : 'pointer-events-none opacity-0')} role="toolbar" aria-label={t('পর্দার নিয়ন্ত্রণ', 'Screen controls')}>
        {PRESETS.map((p, n) => <button key={p} type="button" aria-pressed={preset === p} onClick={() => pick(p)} className={cn('min-h-11 whitespace-nowrap rounded-md px-3 font-semibold', preset === p ? 'bg-gold text-[#10231a]' : 'hover:bg-white/15')}>{names[p]} <kbd className="font-sans opacity-60">{n + 1}</kbd></button>)}
        <button type="button" aria-pressed={code} onClick={flip} className="flex min-h-11 items-center gap-2 rounded-md px-3 font-semibold hover:bg-white/15"><QrCode className="size-5" aria-hidden />QR <kbd className="font-sans opacity-60">Q</kbd></button>
        <button type="button" onClick={full} className="flex min-h-11 items-center gap-2 whitespace-nowrap rounded-md px-3 font-semibold hover:bg-white/15"><Maximize className="size-5" aria-hidden />{t('পুরো পর্দা', 'Full screen')} <kbd className="font-sans opacity-60">F</kbd></button>
      </div>
    </div>
  )
}

const useWho = (m: LiveView) => { const { f } = useI18n(); return (id: string | null) => playerOf(m.players, id, f) || '—' }

function Full({ m, table, sponsors, code }: { m: LiveView; table: TableRow[]; sponsors: Sponsor[]; code: boolean }) {
  const { t, f } = useI18n(); const score = useScore(m); const on = sideOn(m); const c = m.cards.at(-1); const line = lineText(m, f, t); const duel = m.engine === 'football' || m.engine === 'generic'
  const row = (s: Side) => { const x = score(s); const strong = on === s || !on; return (
    <div key={s} className={cn('flex items-center portrait:flex-wrap', !strong && 'opacity-75')} style={{ gap: u(2) }}>
      <Mark m={m} side={s} className="h-(--box) w-(--box) rounded-[calc(var(--u)*0.8)] text-[length:calc(var(--box)*0.38)]" />
      <p className="min-w-0 flex-1 truncate py-[0.15em] font-display font-bold" style={size(strong ? 5 : 3.6)}>{teamOf(m, s, f, t)}{m.engine === 'badminton' && on === s && <span className="text-gold"> ●</span>}</p>
      {x && <p className="tnum flex items-baseline whitespace-nowrap font-extrabold leading-none portrait:w-full" style={{ gap: u(1.6), ...size(strong ? 11 : 6) }}><Pop>{x.main}</Pop>{x.note && <span className="text-gold" style={size(strong ? 3.6 : 2.6)}>{m.engine === 'cricket' ? x.note : `(${x.note})`}</span>}</p>}
    </div>) }
  return (
    <div className="flex h-full flex-col" style={{ padding: `${u(2.4)} ${u(3)} 0`, ['--box' as string]: u(6.4) }}>
      <header className="flex items-center justify-between" style={{ gap: u(2), ...size(1.9) }}><p className="flex min-w-0 items-center" style={{ gap: u(1.2) }}><img src="/images/logo.png" alt="" style={{ width: u(4.4), height: u(4.4) }} /><span className="truncate text-white/85"><Stage m={m} /></span></p>
        <p className="flex items-center whitespace-nowrap font-bold text-gold" style={{ gap: u(1.4) }}>{isOn(m) && <span className="flex items-center rounded-[calc(var(--u)*0.4)] bg-[#d90429] text-white" style={{ gap: u(0.6), padding: `${u(0.4)} ${u(1)}` }}><i className="live-dot rounded-full bg-white" style={{ width: u(0.9), height: u(0.9) }} />{t('লাইভ', 'Live')}</span>}{phaseText(m, f, t)}</p></header>
      {duel ? <div className="grid grid-cols-[1fr_auto_1fr] items-center text-center portrait:grid-cols-2" style={{ gap: u(2), marginTop: u(3) }}>{SIDES.map((s) => <div key={s} className={cn('grid min-w-0 justify-items-center', s === 'a' ? 'order-1' : 'order-3')} style={{ gap: u(1.2), ['--box' as string]: u(11) }}><Mark m={m} side={s} className="h-(--box) w-(--box) rounded-[calc(var(--u)*1)] text-[length:calc(var(--box)*0.38)]" /><p className="line-clamp-2 py-[0.15em] font-display font-bold" style={size(3.6)}>{teamOf(m, s, f, t)}</p></div>)}
        <div className="order-2 portrait:order-4 portrait:col-span-2"><p className="tnum whitespace-nowrap font-extrabold leading-none" style={size(17)}>{score('a') ? <><Pop>{score('a')!.main}</Pop><span className="text-white/40"> – </span><Pop>{score('b')!.main}</Pop></> : <span className="text-white/60" style={size(6)}>{t('বনাম', 'v')}</span>}</p>{score('a')?.note && <p className="tnum text-gold" style={size(2.6)}>{t('টাইব্রেকার', 'Shoot-out')} {score('a')!.note}–{score('b')!.note}</p>}<p className="tnum font-bold text-gold" style={{ marginTop: u(1), ...size(5) }}><Clock match={m} /></p></div></div>
        : <div className="grid" style={{ gap: u(1.4), marginTop: u(2.4) }}>{(on === 'b' ? (['b', 'a'] as const) : SIDES).map(row)}</div>}
      {(line || c) && <p className="flex flex-wrap items-baseline font-display font-semibold text-gold" style={{ columnGap: u(3), marginTop: u(1.6), ...size(2.7) }}><span>{line}</span>{c && isOn(m) && !c.closed && <span className="tnum text-white">{t('রান রেট', 'Run rate')} {f.num(c.crr, 2)}{c.rrr !== null && ` · ${t('দরকার', 'Required')} ${f.num(c.rrr, 2)}`}</span>}</p>}
      <Rotate m={m} table={table} code={code} />
      <Ticker sponsors={sponsors} />
    </div>
  )
}

const Tab = ({ title, children }: { title: string; children: ReactNode }) => <div className="h-full"><h2 className="font-display font-bold text-gold" style={{ marginBottom: u(0.8), ...size(2.3) }}>{title}</h2>{children}</div>
const Line = ({ left, right, strong, note }: { left: string; right: string; strong?: boolean; note?: string }) => <p className="flex items-baseline justify-between border-b border-white/15" style={{ gap: u(2), padding: `${u(0.55)} 0`, ...size(2.3) }}><span className="min-w-0 truncate"><span className={cn(strong && 'font-bold')}>{left}</span>{note && <span className="text-white/65" style={{ marginLeft: u(1), ...size(1.6) }}>{note}</span>}</span><span className="tnum whitespace-nowrap font-bold">{right}</span></p>
/** Panels that change every 12 seconds. The score above them never leaves the screen. */
function Rotate({ m, table, code }: { m: LiveView; table: TableRow[]; code: boolean }) {
  const { t, f } = useI18n(); const who = useWho(m); const [n, setN] = useState(0); const c = m.cards.at(-1); const panels: [string, ReactNode][] = []
  if (c && !c.closed && isOn(m)) {
    const bowl = c.bowling.find((x) => x.player_id === c.bowler)
    panels.push(['now', <div key="now" className="grid grid-cols-1 landscape:grid-cols-2" style={{ gap: u(3) }}>
      <Tab title={t('ব্যাটিং', 'Batting')}>{[c.striker, c.nonStriker].map((id, k) => { const x = c.batting.find((y) => y.player_id === id); return <Line key={k} strong={k === 0} left={`${who(id)}${k === 0 ? ' *' : ''}`} right={`${f.num(x?.runs ?? 0)} (${f.num(x?.balls ?? 0)})`} /> })}<Line left={t('জুটি', 'Partnership')} right={`${f.num(c.partnership.runs)} (${f.num(c.partnership.balls)})`} /></Tab>
      <Tab title={t('বোলিং', 'Bowling')}><Line strong left={who(c.bowler)} right={`${f.num(bowl?.wickets ?? 0)}/${f.num(bowl?.runs ?? 0)} (${f.overs(bowl?.balls ?? 0)})`} /><div className="flex" style={{ gap: u(0.9), marginTop: u(1.4) }}>{m.balls.filter((b) => b.innings === c.number).slice(-5).map((b) => <span key={b.id} className={cn('tnum grid place-items-center rounded-full font-extrabold', b.wicket && b.wicket !== 'retired_hurt' ? 'bg-[#d90429]' : b.runs === 6 ? 'bg-gold text-[#10231a]' : b.runs === 4 ? 'bg-[#4fd07d] text-[#04170d]' : 'bg-white/15')} style={{ width: u(4.6), height: u(4.6), ...size(b.extra ? 1.8 : 2.4) }}>{b.wicket === 'retired_hurt' ? 'R' : b.wicket ? 'W' : b.extra ? `${{ wide: 'Wd', noball: 'Nb', bye: 'B', legbye: 'Lb' }[b.extra] ?? ''}${b.extra === 'noball' ? (b.runs ? f.num(b.runs) : '') : b.extras > 1 ? f.num(b.extras) : ''}` : f.num(b.runs)}</span>)}</div></Tab></div>])
  }
  for (const card of m.cards) {
    panels.push([`bat${card.number}`, <Tab key="bat" title={`${teamOf(m, card.side, f, t)}, ${t('ব্যাটিং', 'batting')}`}><div className="grid grid-cols-1 landscape:grid-cols-2" style={{ columnGap: u(4) }}>{card.batting.slice(-10).map((x) => <Line key={x.player_id} strong={!x.out} left={who(x.player_id)} note={outText(x.out, who, t)} right={`${f.num(x.runs)} (${f.num(x.balls)})`} />)}</div></Tab>])
    if (card === c) panels.push([`bowl${card.number}`, <Tab key="bowl" title={`${teamOf(m, card.side === 'a' ? 'b' : 'a', f, t)}, ${t('বোলিং', 'bowling')}`}><div className="grid grid-cols-1 landscape:grid-cols-2" style={{ columnGap: u(4) }}>{card.bowling.slice(0, 10).map((x) => <Line key={x.player_id} strong={x.player_id === card.bowler} left={who(x.player_id)} note={`${t('ইকোনমি', 'Econ')} ${f.num(rateOf(x.runs, x.balls), 2)}`} right={`${f.num(x.wickets)}/${f.num(x.runs)} (${f.overs(x.balls)})`} />)}</div></Tab>])
  }
  if (m.cards.some((x) => x.balls > 5)) panels.push(['worm', <div key="worm" className="stadium mx-auto h-full overflow-hidden rounded-[calc(var(--u)*0.8)] landscape:w-[calc(var(--u)*52)]"><Worm cards={m.cards} m={m} /></div>])
  const events = m.events.filter((e) => ['goal', 'penalty', 'own_goal', 'yellow', 'red', 'substitution', 'period_end'].includes(e.kind)).slice(-8).reverse()
  if (m.engine === 'football' && events.length) panels.push(['events', <Tab key="events" title={t('ম্যাচের ঘটনা', 'Match events')}><div className="grid grid-cols-1 landscape:grid-cols-2" style={{ columnGap: u(4) }}>{events.map((e) => <Line key={e.id} left={eventText(e, m, m.players, f, t)} right={`${f.num(e.minute)}′`} strong={e.kind === 'goal'} />)}</div></Tab>])
  if ((m.engine === 'badminton' || m.engine === 'generic') && m.sets.length) panels.push(['sets', <Tab key="sets" title={t('পর্বের ফল', 'Score by period')}>{SIDES.map((s) => <p key={s} className="flex items-center border-b border-white/15" style={{ gap: u(2), padding: `${u(0.8)} 0`, ...size(3) }}><span className="min-w-0 flex-1 truncate font-semibold">{teamOf(m, s, f, t)}</span>{m.sets.map((x, k) => <span key={k} className={cn('tnum text-right font-extrabold', x[s] > x[s === 'a' ? 'b' : 'a'] && 'text-gold')} style={{ minWidth: u(5), ...size(4) }}>{f.num(x[s])}</span>)}</p>)}</Tab>])
  if (table.length) panels.push(['table', <Tab key="table" title={t('পয়েন্ট টেবিল', 'Points table')}><div className="grid grid-cols-1 landscape:grid-cols-2" style={{ columnGap: u(4) }}>{table.slice(0, 8).map((x, k) => <Line key={x.team} strong={x.team === m.a?.id || x.team === m.b?.id} left={`${f.num(k + 1)}. ${say(x, f)}`} note={`${t('ম্যাচ', 'Played')} ${f.num(x.played)}${x.nrr === null ? '' : ` · NRR ${f.num(x.nrr, 2)}`}`} right={`${f.num(x.points)} ${t('পয়েন্ট', 'pts')}`} />)}</div></Tab>])
  if (!m.cards.length && !events.length && m.players.length) panels.push(['squads', <div key="squads" className="grid grid-cols-2" style={{ gap: u(4) }}>{SIDES.map((s) => <Tab key={s} title={teamOf(m, s, f, t)}>{m.players.filter((p) => p.team === m[s]?.id).slice(0, 11).map((p) => <p key={p.id} className="truncate" style={size(1.9)}>{p.jersey !== null && `${f.num(p.jersey)}. `}{say(p, f)}{p.captain && ` (${t('অধি.', 'c')})`}</p>)}</Tab>)}</div>])
  const count = panels.length; useEffect(() => { if (count < 2) return; const id = setInterval(() => setN((v) => v + 1), EVERY); return () => clearInterval(id) }, [count])
  if (!count) return <div className="flex-1" />; const [key, body] = panels[n % count]
  return (
    <div className="relative min-h-0 flex-1 overflow-hidden border-t border-white/20" style={{ marginTop: u(1.6), paddingTop: u(1.6), paddingRight: code ? u(13.5) : 0 }}>
      <AnimatePresence mode="wait" initial={false}><motion.div key={key} className="h-full" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.35 }}>{body}</motion.div></AnimatePresence>
      {count > 1 && <div className="absolute right-0 flex" style={{ top: u(1.6), gap: u(0.5) }} aria-hidden>{panels.map(([k]) => <i key={k} className={cn('rounded-full', k === key ? 'bg-gold' : 'bg-white/25')} style={{ width: k === key ? u(2) : u(0.7), height: u(0.7) }} />)}</div>}
    </div>
  )
}

const Sponsored = ({ s }: { s: Sponsor }) => <span className="flex items-center whitespace-nowrap font-bold" style={{ gap: u(1), marginRight: u(5), ...size(2) }}>{s.logo_url && <img src={mediaUrl(s.logo_url)!} alt="" className="rounded-[calc(var(--u)*0.3)] bg-white object-contain" style={{ height: u(3.4), maxWidth: u(9), padding: u(0.2) }} />}{s.name}</span>
function Ticker({ sponsors }: { sponsors: Sponsor[] }) {
  if (!sponsors.length) return <div style={{ height: u(2) }} />
  const loop = Array.from({ length: Math.max(2, Math.ceil(12 / sponsors.length)) }, () => sponsors).flat()
  return <div className="flex items-center overflow-hidden bg-[#04170d] text-white" style={{ height: u(5.4), margin: `${u(1)} ${u(-3)} 0` }}><div className="ticker flex w-max" style={{ animationDuration: `${loop.length * 4}s` }}>{[0, 1].map((k) => <div key={k} className="flex" aria-hidden={k === 1}>{loop.map((s, n) => <Sponsored key={n} s={s} />)}</div>)}</div></div>
}

/** A strip for the bottom of a video stream. The rest stays empty, for OBS and similar tools. */
function Lower({ m, sponsors }: { m: LiveView; sponsors: Sponsor[] }) {
  const { t, f } = useI18n(); const who = useWho(m); const score = useScore(m); const on = sideOn(m); const c = m.cards.at(-1); const [n, setN] = useState(0); const bowl = c?.bowling.find((x) => x.player_id === c.bowler)
  useEffect(() => { if (sponsors.length < 2) return; const id = setInterval(() => setN((v) => v + 1), 8000); return () => clearInterval(id) }, [sponsors.length]); const s = sponsors[n % (sponsors.length || 1)]
  const team = (x: Side) => { const v = score(x); return <div key={x} className={cn('flex min-w-0 flex-1 items-center', on === x || !on ? 'bg-[#0b6e2e]' : 'bg-[#06351a]')} style={{ gap: u(1.2), padding: `${u(0.9)} ${u(1.4)}` }}><TeamMark name={teamOf(m, x, f, t)} short={m[x]?.short} color={m[x]?.color} logo={mediaUrl(m[x]?.logo)} className="h-(--box) w-(--box) rounded-[calc(var(--u)*0.4)] text-[length:calc(var(--box)*0.38)]" /><span className="min-w-0 flex-1 truncate font-display font-bold" style={size(2.2)}>{teamOf(m, x, f, t)}</span>{v && <span className="tnum whitespace-nowrap font-extrabold" style={size(3.6)}><Pop>{v.main}</Pop>{v.note && <span className="text-gold" style={{ marginLeft: u(0.7), ...size(1.8) }}>{m.engine === 'cricket' ? v.note : `(${v.note})`}</span>}</span>}</div> }
  return (
    <div className="absolute inset-x-0 bottom-0" style={{ padding: `0 ${u(4)} ${u(3)}`, ['--box' as string]: u(3.8) }}>
      <div className="overflow-hidden rounded-[calc(var(--u)*0.6)] shadow-2xl"><div className="bpl-stripe" aria-hidden />
        <div className="flex portrait:flex-col">{SIDES.map(team)}{m.engine === 'football' && <div className="tnum grid place-items-center bg-[#04170d] font-extrabold text-gold" style={{ padding: `0 ${u(1.6)}`, ...size(3) }}>{m.phase === 'playing' ? <Clock match={m} /> : <span style={size(1.8)}>{phaseText(m, f, t)}</span>}</div>}</div>
        <div className="flex flex-wrap items-center justify-between bg-[#04170d]" style={{ gap: `${u(0.4)} ${u(3)}`, padding: `${u(0.8)} ${u(1.4)}`, ...size(1.8) }}>
          {c && !c.closed && isOn(m) ? <><span className="tnum">{[c.striker, c.nonStriker].map((id, k) => { const x = c.batting.find((y) => y.player_id === id); return <span key={k} className={cn(k === 0 && 'font-bold')} style={{ marginRight: u(2) }}>{who(id)}{k === 0 && '*'} {f.num(x?.runs ?? 0)} ({f.num(x?.balls ?? 0)})</span> })}</span><span className="tnum">{who(c.bowler)} {f.num(bowl?.wickets ?? 0)}/{f.num(bowl?.runs ?? 0)}</span></> : <span className="font-semibold">{phaseText(m, f, t)}</span>}
          <span className="font-semibold text-gold">{lineText(m, f, t)}</span>{s && <span className="flex items-center" style={{ gap: u(0.8) }}>{s.logo_url && <img src={mediaUrl(s.logo_url)!} alt="" className="bg-white object-contain" style={{ height: u(2.4) }} />}{s.name}</span>}
        </div></div>
    </div>
  )
}

function Minimal({ m }: { m: LiveView }) {
  const { t, f } = useI18n(); const score = useScore(m); const on = sideOn(m); const list: readonly Side[] = m.engine === 'cricket' && on ? [on] : SIDES
  return (
    <div className="grid h-full content-center justify-items-center text-center" style={{ gap: u(2), padding: u(3) }}>
      <div className={cn('grid w-full items-center', list.length > 1 && 'landscape:grid-cols-2')} style={{ gap: u(3) }}>{list.map((s) => <div key={s} className="min-w-0"><p className="truncate py-[0.15em] font-display font-bold" style={size(list.length > 1 ? 4.4 : 6)}>{teamOf(m, s, f, t)}</p><p className="tnum whitespace-nowrap font-extrabold leading-none" style={{ marginTop: u(1.4), ...size(list.length > 1 ? (m.engine === 'cricket' ? 12 : 22) : 24) }}>{score(s) ? <Pop>{score(s)!.main}</Pop> : '—'}</p>{score(s)?.note && <p className="tnum font-bold text-gold" style={size(5)}>{m.engine === 'cricket' ? `${score(s)!.note} ${t('ওভার', 'overs')}` : score(s)!.note}</p>}</div>)}</div>
      <p className="tnum font-bold text-gold" style={size(6)}><Clock match={m} /></p><p className="font-display font-semibold text-gold" style={size(3.4)}>{lineText(m, f, t) || phaseText(m, f, t)}</p>
    </div>
  )
}

/** Fills the screen for a moment after a four, a six, a wicket or a goal. */
function Burst({ m }: { m: LiveView }) {
  const { t, f } = useI18n(); const who = useWho(m); const ball = m.balls.at(-1); const event = m.events.at(-1)
  const found = ball && isOn(m) ? { id: ball.id, big: ball.wicket && ball.wicket !== 'retired_hurt' ? t('আউট!', 'OUT!') : ball.runs === 6 ? t('ছক্কা!', 'SIX!') : ball.runs === 4 ? t('চার!', 'FOUR!') : '', small: ball.wicket ? who(ball.out) : who(ball.bat), red: !!ball.wicket }
    : event && isOn(m) ? { id: String(event.id), big: ['goal', 'own_goal'].includes(event.kind) || (event.kind === 'penalty' && m.phase !== 'penalties') ? t('গোল!', 'GOAL!') : '', small: playerOf(m.players, event.player, f) || (event.side ? teamOf(m, event.side, f, t) : ''), red: false } : null
  const [shown, setShown] = useState<string | null>(null); const seen = useRef(found?.id); const id = found?.id; const big = found?.big
  useEffect(() => { if (!id || seen.current === id) return; seen.current = id; if (!big) return; const start = setTimeout(() => setShown(id)); const stop = setTimeout(() => setShown(null), 3600); return () => { clearTimeout(start); clearTimeout(stop); setShown(null) } }, [id, big])
  return <AnimatePresence>{found && shown === found.id && <motion.div key={found.id} className={cn('absolute inset-0 grid content-center justify-items-center text-center', found.red ? 'bg-[#d90429]' : 'bg-gold text-[#10231a]')} initial={{ clipPath: 'inset(0 100% 0 0)' }} animate={{ clipPath: 'inset(0 0% 0 0)' }} exit={{ clipPath: 'inset(0 0 0 100%)' }} transition={{ duration: 0.4 }} role="status"><p className="font-display font-extrabold leading-none" style={size(22)}>{found.big}</p><p className="font-display font-bold" style={{ marginTop: u(3), ...size(6) }}>{found.small}</p></motion.div>}</AnimatePresence>
}
