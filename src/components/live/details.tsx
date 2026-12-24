'use client'
import { useI18n } from '@/components/i18n-provider'
import { Badge, Empty } from '@/components/ui/display'
import { bowlerTakes, rateOf } from '@/lib/bpl/scorecard'
import type { Format, T } from '@/lib/i18n'
import { label } from '@/lib/labels'
import type { LiveBall, LiveCard, LiveView } from '@/lib/live/view'
import { cn, type Row } from '@/lib/utils'
import { Ball } from './board'
import { SIDES, eventText, playerOf, say, teamOf } from './text'

export function outText(out: Row | null, who: (id: string | null) => string, t: T) {
  if (!out) return t('অপরাজিত', 'not out')
  const by = out.fielder_id ? who(out.fielder_id) : ''; const name = label('wicket', out.type, t)
  return `${name}${by && ['caught', 'run_out', 'stumped'].includes(out.type) ? ` (${by})` : ''}${bowlerTakes(out.type) ? `, ${t('বোলার', 'b')} ${who(out.bowler_id)}` : ''}`
}
const useWho = (m: LiveView) => { const { f } = useI18n(); return (id: string | null) => playerOf(m.players, id, f) || '—' }

export function Cards({ m }: { m: LiveView }) {
  const { t, f } = useI18n(); const who = useWho(m); const cell = 'py-2 pl-3 text-right'; const head = cn(cell, 'font-medium')
  if (!m.cards.length) return <Empty title={t('স্কোরকার্ড এখনো শুরু হয়নি', 'No scorecard yet')}>{t('প্রথম ইনিংস শুরু হলে এখানে দেখা যাবে।', 'It appears when the first innings begins.')}</Empty>
  return (
    <div className="grid gap-5 xl:grid-cols-2">{m.cards.map((c) => { const total = Object.values(c.extras).reduce((a, b) => a + b, 0); const idle = m.players.filter((p) => p.team === m[c.side]?.id && !c.batting.some((x) => x.player_id === p.id)); return (
      <section key={c.number} className="rounded-lg border bg-card p-4 sm:p-6">
        <h3 className="flex flex-wrap items-baseline justify-between gap-3 text-2xl"><span>{teamOf(m, c.side, f, t)}</span><span className="tnum">{f.num(c.runs)}/{f.num(c.wickets)} <span className="text-lg text-muted-foreground">({f.overs(c.balls)})</span></span></h3>
        <div className="scroll-x"><table className="tnum mt-3 w-full"><thead><tr className="border-b text-left text-[0.95rem] text-muted-foreground"><th className="py-2 font-medium">{t('ব্যাটিং', 'Batting')}</th><th className={head}>{t('রান', 'R')}</th><th className={head}>{t('বল', 'B')}</th><th className={head}>{t('চার', '4s')}</th><th className={head}>{t('ছক্কা', '6s')}</th><th className={head}>{t('স্ট্রা. রেট', 'SR')}</th></tr></thead>
          <tbody>{c.batting.map((x) => <tr key={x.player_id} className="border-b"><td className="min-w-40 py-2 font-sans"><span className={cn('block font-semibold', !x.out && 'text-primary')}>{who(x.player_id)}</span><span className="text-[0.92rem] text-muted-foreground">{outText(x.out, who, t)}</span></td><td className={cn(cell, 'text-lg font-bold')}>{f.num(x.runs)}</td><td className={cell}>{f.num(x.balls)}</td><td className={cell}>{f.num(x.fours)}</td><td className={cell}>{f.num(x.sixes)}</td><td className={cell}>{x.balls ? f.num((x.runs * 100) / x.balls, 1) : '—'}</td></tr>)}</tbody></table></div>
        <p className="py-2"><span className="text-muted-foreground">{t('অতিরিক্ত', 'Extras')}</span> <strong className="tnum">{f.num(total)}</strong> <span className="text-muted-foreground">({t('ওয়াইড', 'wd')} {f.num(c.extras.wide)}, {t('নো', 'nb')} {f.num(c.extras.noball)}, {t('বাই', 'b')} {f.num(c.extras.bye)}, {t('লেগ বাই', 'lb')} {f.num(c.extras.legbye)})</span></p>
        {!!idle.length && !c.closed && <p className="border-t py-2 text-[0.95rem]"><span className="text-muted-foreground">{t('ব্যাট করতে বাকি', 'Yet to bat')}: </span>{idle.map((p) => say(p, f)).join(', ')}</p>}
        {!!c.fall.length && <p className="border-t py-2 text-[0.95rem]"><span className="text-muted-foreground">{t('উইকেট পতন', 'Fall of wickets')}: </span>{c.fall.map((w) => `${f.num(w.runs)}/${f.num(w.wicket)} (${who(w.player_id)}, ${f.overs(w.balls)})`).join(', ')}</p>}
        <div className="scroll-x"><table className="tnum mt-2 w-full"><thead><tr className="border-b text-left text-[0.95rem] text-muted-foreground"><th className="py-2 font-medium">{t('বোলিং', 'Bowling')}</th><th className={head}>{t('ওভার', 'O')}</th><th className={head}>{t('মেডেন', 'M')}</th><th className={head}>{t('রান', 'R')}</th><th className={head}>{t('উইকেট', 'W')}</th><th className={head}>{t('ইকোনমি', 'Econ')}</th></tr></thead>
          <tbody>{c.bowling.map((x) => <tr key={x.player_id} className="border-b last:border-0"><td className="min-w-40 py-2 font-sans font-semibold">{who(x.player_id)}</td><td className={cell}>{f.overs(x.balls)}</td><td className={cell}>{f.num(x.maidens)}</td><td className={cell}>{f.num(x.runs)}</td><td className={cn(cell, 'text-lg font-bold')}>{f.num(x.wickets)}</td><td className={cell}>{f.num(rateOf(x.runs, x.balls), 2)}</td></tr>)}</tbody></table></div>
      </section>) })}</div>
  )
}

function ballText(b: LiveBall, who: (id: string | null) => string, f: Format, t: T) {
  const run = (n: number) => t(`${f.num(n)} রান`, `${n} run${n === 1 ? '' : 's'}`)
  if (b.wicket === 'retired_hurt') return t(`${who(b.out)} আহত হয়ে অবসরে গেলেন।`, `${who(b.out)} retires hurt.`)
  if (b.wicket) return `${t('আউট!', 'Out!')} ${who(b.out)}, ${outText({ type: b.wicket, bowler_id: b.bowl, fielder_id: b.fielder }, who, t)}।${b.runs ? ` ${run(b.runs)}।` : ''}`.replaceAll('।', t('।', '.'))
  if (b.extra === 'wide') return t('ওয়াইড', 'Wide') + (b.extras > 1 ? `, ${run(b.extras)}` : '')
  if (b.extra === 'noball') return t('নো বল', 'No ball') + (b.runs ? `, ${run(b.runs)}` : '')
  if (b.extra === 'bye' || b.extra === 'legbye') return `${b.extra === 'bye' ? t('বাই', 'Byes') : t('লেগ বাই', 'Leg byes')}, ${run(b.extras)}`
  return b.runs === 6 ? t('ছক্কা!', 'Six!') : b.runs === 4 ? t('চার!', 'Four!') : b.runs ? run(b.runs) : t('রান হয়নি', 'No run')
}

/** Newest first. Cricket is grouped by over; the other sports list what happened. */
export function Commentary({ m, limit }: { m: LiveView; limit?: number }) {
  const { t, f } = useI18n(); const who = useWho(m)
  if (m.engine === 'cricket') {
    const balls = [...m.balls].reverse().slice(0, limit); if (!balls.length) return <Empty title={t('এখনো কোনো বল হয়নি', 'No ball bowled yet')} />
    const groups = new Map<string, LiveBall[]>(); for (const b of balls) { const key = `${b.innings}:${b.over}`; groups.set(key, [...(groups.get(key) ?? []), b]) } const overs = [...groups]
    return <div className="grid gap-4">{overs.map(([key, list]) => { const sum = list.reduce((n, b) => n + b.runs + b.extras, 0); return (
      <section key={key} className="rounded-lg border bg-card"><h3 className="flex justify-between gap-3 border-b px-4 py-2.5 text-lg"><span>{teamOf(m, m.cards.find((c) => c.number === list[0].innings)?.side ?? 'a', f, t)}, {t('ওভার', 'over')} {f.num(list[0].over + 1)}</span><span className="tnum text-muted-foreground">{f.num(sum)} {t('রান', sum === 1 ? 'run' : 'runs')}</span></h3>
        <ul className="divide-y px-4">{list.map((b) => <li key={b.id} className="grid grid-cols-[2.4rem_2.6rem_1fr] items-center gap-2 py-2.5"><span className="tnum text-muted-foreground">{f.digits(`${b.over}.${b.ball}`)}</span><Ball b={b} /><span className="min-w-0"><span className={cn('font-semibold', (b.wicket || b.runs === 6 || b.runs === 4) && 'text-primary')}>{ballText(b, who, f, t)}</span><span className="block text-[0.95rem] text-muted-foreground">{t(`${who(b.bowl)} থেকে ${who(b.bat)}`, `${who(b.bowl)} to ${who(b.bat)}`)}</span></span></li>)}</ul></section>) })}</div>
  }
  const list = [...m.events].reverse().filter((e) => m.engine !== 'football' || !['clock_pause', 'clock_resume'].includes(e.kind)).slice(0, limit); if (!list.length) return <Empty title={t('এখনো কিছু ঘটেনি', 'Nothing has happened yet')} />
  return <ol className="divide-y rounded-lg border bg-card">{list.map((e) => <li key={e.id} className="flex items-center gap-4 px-4 py-3 sm:px-6">{m.engine === 'football' && <span className="tnum w-10 shrink-0 text-xl font-bold text-primary">{f.num(e.minute)}′</span>}<span className={cn('h-5 w-3.5 shrink-0 rounded-[2px]', e.kind === 'yellow' ? 'bg-[#f5c518]' : e.kind === 'red' ? 'bg-[#d90429]' : ['goal', 'penalty', 'own_goal'].includes(e.kind) ? 'size-4 rounded-full bg-primary' : 'size-2.5 rounded-full bg-[var(--line)]')} aria-hidden /><span className={cn(['goal', 'penalty', 'own_goal'].includes(e.kind) && 'font-semibold')}>{eventText(e, m, m.players, f, t)}</span></li>)}</ol>
}

// ---------- charts: plain SVG, so the page stays light on a slow phone ----------
const W = 640; const H = 240; const L = 40; const B = 28
export function Worm({ cards, m }: { cards: LiveCard[]; m: LiveView }) {
  const { t, f } = useI18n(); if (!cards.some((c) => c.worm.length > 1)) return null
  const overs = Math.max(...cards.map((c) => c.oversLimit)); const top = Math.max(20, ...cards.map((c) => c.runs), ...cards.map((c) => c.target ?? 0)) * 1.08; const x = (o: number) => L + (o / overs) * (W - L - 10); const y = (r: number) => H - B - (r / top) * (H - B - 10)
  const colors = ['var(--primary)', 'var(--fg)']; const step = Math.max(1, Math.ceil(overs / 10)); const lines = [0.25, 0.5, 0.75, 1].map((k) => Math.round((top * k) / 10) * 10)
  const perOver = (c: LiveCard) => c.worm.slice(1).map((p, n) => ({ over: n, runs: p.runs - c.worm[n].runs, out: p.wickets - c.worm[n].wickets })); const most = Math.max(6, ...cards.flatMap((c) => perOver(c).map((o) => o.runs))); const bw = (W - L - 10) / overs / (cards.length + 0.6)
  return (
    <figure className="rounded-lg border bg-card p-4 sm:p-6">
      <figcaption className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1"><h3 className="mr-auto text-xl">{t('রানের গতি', 'Run progress')}</h3>{cards.map((c, n) => <span key={c.number} className="flex items-center gap-2 font-semibold"><i className="h-1.5 w-6 rounded-full" style={{ background: colors[n] }} aria-hidden />{teamOf(m, c.side, f, t)}</span>)}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="tnum w-full" role="img" aria-label={cards.map((c) => t(`${teamOf(m, c.side, f, t)} ${f.overs(c.balls)} ওভারে ${f.num(c.runs)} রান`, `${teamOf(m, c.side, f, t)} ${c.runs} runs in ${f.overs(c.balls)} overs`)).join('; ')}>
        {lines.map((r) => <g key={r}><line x1={L} x2={W - 10} y1={y(r)} y2={y(r)} stroke="var(--line)" /><text x={L - 8} y={y(r) + 4} textAnchor="end" fontSize="13" fill="var(--muted-fg)">{f.num(r)}</text></g>)}
        <line x1={L} x2={W - 10} y1={y(0)} y2={y(0)} stroke="var(--muted-fg)" />
        {Array.from({ length: Math.floor(overs / step) }, (_, n) => (n + 1) * step).map((o) => <text key={o} x={x(o)} y={H - 8} textAnchor="middle" fontSize="13" fill="var(--muted-fg)">{f.num(o)}</text>)}
        {cards.map((c, n) => <g key={c.number}><polyline points={[...c.worm, ...c.fall.map((w) => ({ over: w.balls / 6, runs: w.runs }))].sort((p, q) => p.over - q.over || p.runs - q.runs).map((p) => `${x(p.over)},${y(p.runs)}`).join(' ')} fill="none" stroke={colors[n]} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />{c.fall.map((w, k) => <circle key={k} cx={x(w.balls / 6)} cy={y(w.runs)} r="5" fill="#d90429" stroke="var(--card)" strokeWidth="2" />)}</g>)}
      </svg>
      <p className="mb-1 mt-5 font-semibold">{t('প্রতি ওভারে রান', 'Runs in each over')}</p>
      <svg viewBox={`0 0 ${W} 110`} className="tnum w-full" aria-hidden>{cards.map((c, n) => perOver(c).map((o) => { const h = (o.runs / most) * 78; const left = x(o.over) + bw * (n + 0.3); return <g key={`${n}-${o.over}`}><rect x={left} y={96 - h} width={bw * 0.86} height={Math.max(1.5, h)} fill={colors[n]} rx="2" />{Array.from({ length: o.out }, (_, k) => <circle key={k} cx={left + bw * 0.43} cy={88 - h - k * 10} r="4" fill="#d90429" />)}</g> }))}<line x1={L} x2={W - 10} y1={96.5} y2={96.5} stroke="var(--muted-fg)" /></svg>
      <p className="mt-2 text-[0.95rem] text-muted-foreground"><i className="mr-1.5 inline-block size-2.5 rounded-full bg-[#d90429]" aria-hidden />{t('লাল বিন্দু মানে উইকেট', 'A red dot marks a wicket')}</p>
    </figure>
  )
}
/** The lead after every point: above the line for the first side, below it for the second. */
function Lead({ m }: { m: LiveView }) {
  const { t, f } = useI18n(); const last = m.events.filter((e) => e.kind === 'point').reduce<{ at: number; list: number[]; a: number; b: number; key: number }>((s, e) => {
    // Badminton starts from zero in every game; other sports keep one running lead.
    if (m.engine === 'badminton') { const done = m.sets[s.key]; if (done && s.a === done.a && s.b === done.b && m.sets.length > s.key + 1) s = { at: 0, list: [0], a: 0, b: 0, key: s.key + 1 } }
    const a = s.a + (e.side === 'a' ? e.value : 0); const b = s.b + (e.side === 'b' ? e.value : 0); return { ...s, a, b, list: [...s.list, a - b] }
  }, { at: 0, list: [0], a: 0, b: 0, key: 0 }); const list = last.list; if (list.length < 3) return null
  const most = Math.max(3, ...list.map(Math.abs)); const x = (n: number) => 10 + (n / (list.length - 1)) * (W - 20); const y = (v: number) => 90 - (v / most) * 76
  return (
    <figure className="rounded-lg border bg-card p-4 sm:p-6"><figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-xl">{t('কে এগিয়ে', 'Who leads')}{m.engine === 'badminton' && `, ${t('গেম', 'game')} ${f.num(last.key + 1)}`}</h3><span className="text-muted-foreground">{list.at(-1) ? t(`${teamOf(m, list.at(-1)! > 0 ? 'a' : 'b', f, t)} ${f.num(Math.abs(list.at(-1)!))} পয়েন্টে এগিয়ে`, `${teamOf(m, list.at(-1)! > 0 ? 'a' : 'b', f, t)} lead by ${Math.abs(list.at(-1)!)}`) : t('সমান', 'Level')}</span></figcaption>
      <p className="truncate font-semibold">{teamOf(m, 'a', f, t)}</p><svg viewBox={`0 0 ${W} 180`} className="w-full" aria-hidden><polygon points={`${x(0)},90 ${list.map((v, n) => `${x(n)},${y(v)}`).join(' ')} ${x(list.length - 1)},90`} fill="var(--primary)" opacity="0.22" /><line x1="10" x2={W - 10} y1="90" y2="90" stroke="var(--muted-fg)" /><polyline points={list.map((v, n) => `${x(n)},${y(v)}`).join(' ')} fill="none" stroke="var(--primary)" strokeWidth="3.5" strokeLinejoin="round" /><circle cx={x(list.length - 1)} cy={y(list.at(-1)!)} r="6" fill="var(--primary)" /></svg><p className="truncate font-semibold">{teamOf(m, 'b', f, t)}</p></figure>
  )
}
function Pitch({ m }: { m: LiveView }) {
  const { t, f } = useI18n(); const list = m.events.filter((e) => ['goal', 'own_goal', 'penalty', 'yellow', 'red'].includes(e.kind) && e.period < 5); if (!list.length) return null
  const end = m.rules.halfMinutes * 2 + (m.period > 2 ? 30 : 0); const x = (n: number) => 14 + (Math.min(n, end) / end) * (W - 28)
  return (
    <figure className="rounded-lg border bg-card p-4 sm:p-6"><figcaption className="mb-2"><h3 className="text-xl">{t('ম্যাচের গতিপথ', 'Match timeline')}</h3></figcaption><p className="truncate font-semibold">{teamOf(m, 'a', f, t)}</p>
      <svg viewBox={`0 0 ${W} 140`} className="tnum w-full" aria-hidden><rect x="14" y="66" width={W - 28} height="8" rx="4" fill="var(--muted)" />{m.status !== 'scheduled' && <rect x="14" y="66" width={Math.max(0, x(m.phase === 'over' || m.status === 'completed' ? end : Math.max(m.phase === 'break' ? m.rules.halfMinutes : 0, ...m.events.map((e) => e.minute))) - 14)} height="8" rx="4" fill="var(--primary)" opacity="0.45" />}
        {[0, m.rules.halfMinutes, m.rules.halfMinutes * 2, ...(m.period > 2 ? [end] : [])].map((n) => <g key={n}><line x1={x(n)} x2={x(n)} y1="60" y2="80" stroke="var(--muted-fg)" /></g>)}
        {list.map((e) => { const side = e.kind === 'own_goal' ? (e.side === 'a' ? 'b' : 'a') : e.side; const up = side === 'a'; const y = up ? 38 : 102; const near = list.filter((o) => o.id < e.id && Math.abs(o.minute - e.minute) < end / 30 && (o.kind === 'own_goal' ? o.side !== e.side : o.side === e.side)).length; const cy = up ? y - near * 20 : y + near * 20
          return <g key={e.id}><line x1={x(e.minute)} x2={x(e.minute)} y1="70" y2={cy} stroke="var(--line)" />{e.kind === 'yellow' || e.kind === 'red' ? <rect x={x(e.minute) - 6} y={cy - 9} width="12" height="18" rx="2" fill={e.kind === 'red' ? '#d90429' : '#f5c518'} /> : <circle cx={x(e.minute)} cy={cy} r="9" fill="var(--primary)" />}<text x={x(e.minute)} y={up ? cy - 14 : cy + 24} textAnchor="middle" fontSize="12" fill="var(--muted-fg)">{f.num(e.minute)}</text></g> })}</svg>
      <p className="truncate font-semibold">{teamOf(m, 'b', f, t)}</p></figure>
  )
}
export const Momentum = ({ m }: { m: LiveView }) => (m.engine === 'cricket' ? <Worm cards={m.cards} m={m} /> : m.engine === 'football' ? <Pitch m={m} /> : <Lead m={m} />)

export function Squads({ m }: { m: LiveView }) {
  const { t, f } = useI18n(); if (!m.players.length) return <Empty title={t('দলের তালিকা এখনো দেওয়া হয়নি', 'Squads have not been published yet')} />
  return <div className="grid gap-5 md:grid-cols-2">{SIDES.map((s) => <section key={s} className="rounded-lg border bg-card p-4 sm:p-6"><h3 className="flex items-center gap-3 text-2xl"><i className="h-7 w-2 rounded-full" style={{ background: m[s]?.color }} aria-hidden />{teamOf(m, s, f, t)}</h3>
    <ul className="mt-3 divide-y">{m.players.filter((p) => p.team === m[s]?.id).map((p) => <li key={p.id} className="flex items-center gap-3 py-2.5"><span className="tnum w-8 shrink-0 text-lg font-bold text-primary">{p.jersey === null ? '' : f.num(p.jersey)}</span><span className="min-w-0 flex-1 truncate font-semibold">{say(p, f)}</span>{p.captain && <Badge tone="gold">{t('অধিনায়ক', 'Captain')}</Badge>}<span className="text-[0.95rem] text-muted-foreground">{label('playerRole', p.role, t)}</span></li>)}</ul></section>)}</div>
}
