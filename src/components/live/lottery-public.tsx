'use client'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Copy, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Badge, LiveBadge, TeamMark } from '@/components/ui/display'
import { mediaUrl } from '@/lib/env'
import { label } from '@/lib/labels'
import type { LotteryPick, LotteryPublic, LotteryTeam } from '@/lib/live/view'
import { cn } from '@/lib/utils'
import { useFeed } from './use-live'

/** The live draw as visitors see it. The database announces a change; the public API answers it. */
export function usePublicLottery(initial: LotteryPublic[]) {
  return useFeed<LotteryPublic[]>('/api/public/bpl/lottery/active', initial, [], 15, 'bpl-lottery').data
}

/** How many players of each category every team holds. */
export function counters(team: LotteryTeam, picks: LotteryPick[]) {
  const own = picks.filter((p) => p.team_id === team.id)
  const codes = [...new Set(own.map((p) => p.category).filter(Boolean))] as string[]
  return { total: own.length, codes: codes.map((code) => ({ code, n: own.filter((p) => p.category === code).length })) }
}

const teamOf = (teams: LotteryTeam[], id: string) => teams.find((x) => x.id === id) ?? null

/** The homepage section. It appears only while the draw is running, and leaves no gap when it ends. */
export function LotteryHome({ initial }: { initial: LotteryPublic[] }) {
  const { t, f } = useI18n(); const list = usePublicLottery(initial)
  const draw = list.find((x) => x.status === 'running'); if (!draw) return null
  const last = draw.picks[draw.picks.length - 1] ?? null
  return (
    <section className="stadium" aria-label={t('লাইভ লটারি', 'Live lottery')}>
      <div className="bpl-stripe" aria-hidden />
      <div className="shell grid gap-6 py-8 lg:grid-cols-[1.15fr_1fr] lg:py-10">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <LiveBadge>{t('লাইভ লটারি', 'Live lottery')}</LiveBadge>
            <p className="font-display text-xl font-bold text-white">{draw.competition?.bn || t('দল লটারি', 'Team lottery')}</p>
          </div>
          <p className="mt-2 text-white/80">
            {t(`${f.num(draw.picks.length)} / ${f.num(draw.pool_size)} জন ড্রয় হয়েছে`, `${draw.picks.length} of ${draw.pool_size} drawn`)}
            {draw.min_per_category > 1 && ` · ${t(`প্রতিটি দল প্রতিটি ক্যাটাগরি থেকে ${f.num(draw.min_per_category)} জন পাবে`, `Every team gets ${draw.min_per_category} from each category`)}`}
          </p>
          <PickCard pick={last} team={last ? teamOf(draw.teams, last.team_id) : null} />
          <Ticker picks={draw.picks} teams={draw.teams} />
        </div>
        <TeamCounters draw={draw} />
      </div>
      <div className="shell pb-8">
        <Button asChild variant="gold"><Link href="/bpl/lottery/live">{t('সম্পূর্ণ লটারি দেখুন', 'Watch the whole draw')}<ArrowRight aria-hidden /></Link></Button>
      </div>
    </section>
  )
}

/** The name that was just drawn, with the team colour and the category badge. */
function PickCard({ pick, team }: { pick: LotteryPick | null; team: LotteryTeam | null }) {
  const { t, f } = useI18n(); const calm = useReducedMotion()
  return (
    <div className="mt-4 min-h-40 rounded-lg border border-white/20 bg-white/5 p-5">
      <AnimatePresence mode="wait">
        {pick ? <motion.div key={pick.draw_no} initial={calm ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={calm ? undefined : { opacity: 0, y: -14 }} transition={{ duration: 0.3 }} className="grid gap-3">
          <p className="tnum text-sm text-white/70">{t('এইমাত্র ড্রয় হলো', 'Just drawn')} · {f.num(pick.draw_no)}</p>
          <p className="font-display text-[clamp(1.8rem,5vw,3rem)] font-extrabold leading-tight text-white">{pick.name_bn || pick.name_en}</p>
          <p className="text-white/80">{label('playerRole', pick.role, t)}</p>
          <div className="flex flex-wrap items-center gap-2">
            {pick.category && <Badge tone="gold">{t(`ক্যাটাগরি ${pick.category}`, `Category ${pick.category}`)}</Badge>}
            {team && <span className="inline-flex items-center gap-2 rounded-md px-3 py-1 font-semibold text-white" style={{ background: team.color }}>{team.name_bn || team.name_en}</span>}
          </div>
        </motion.div> : <p className="text-lg text-white/80">{t('প্রস্তুতি চলছে। একটু পরেই প্রথম নাম আসবে।', 'The draw is getting ready. The first name comes in a moment.')}</p>}
      </AnimatePresence>
    </div>
  )
}

/** The last names, moving past like a scoreboard. */
function Ticker({ picks, teams }: { picks: LotteryPick[]; teams: LotteryTeam[] }) {
  const { t, f } = useI18n(); const calm = useReducedMotion()
  const recent = picks.slice(-12)
  if (!recent.length) return null
  const line = recent.map((p) => {
    const team = teamOf(teams, p.team_id)
    return <span key={p.draw_no} className="inline-flex items-center gap-2 px-4">
      <span className="tnum text-white/60">{f.num(p.draw_no)}</span>
      <span className="font-semibold text-white">{p.name_bn || p.name_en}</span>
      {p.category && <span className="rounded bg-white/15 px-1.5 py-0.5 text-xs font-bold text-white">{p.category}</span>}
      {team && <span className="inline-block size-2.5 rounded-full" style={{ background: team.color }} aria-hidden />}
    </span>
  })
  return (
    <div className="mt-4 overflow-hidden rounded-lg border border-white/20 bg-black/20 py-2" aria-label={t('ড্রয়ের তালিকা', 'List of draws')}>
      <div className={cn('flex w-max', !calm && 'ticker')} style={calm ? undefined : { animationDuration: `${Math.max(18, recent.length * 5)}s` }}>{line}{line}</div>
    </div>
  )
}

/** Every team, and how many of each category it holds. */
function TeamCounters({ draw }: { draw: LotteryPublic }) {
  const { t, f } = useI18n()
  return (
    <div className="grid gap-3 self-start sm:grid-cols-2">
      {draw.teams.map((team) => {
        const c = counters(team, draw.picks)
        return <div key={team.id} className="rounded-lg border border-white/20 bg-white/5 p-4">
          <div className="flex items-center gap-3">
            <TeamMark name={team.name_bn || team.name_en} short={team.short_name} color={team.color} logo={mediaUrl(team.logo_url)} />
            <span className="min-w-0 flex-1 truncate font-display text-lg font-bold text-white">{team.name_bn || team.name_en}</span>
            <span className="tnum text-sm text-white/70">{f.num(c.total)}/{f.num(team.cap)}</span>
          </div>
          <ul className="mt-3 flex flex-wrap gap-2">
            {c.codes.length ? c.codes.map((x) => <li key={x.code} className="rounded bg-white/15 px-2 py-1 text-xs font-bold text-white">{x.code} · {f.num(x.n)}</li>) : <li className="text-sm text-white/60">{t('এখনো কোনো খেলোয়াড় নেই', 'No players yet')}</li>}
          </ul>
        </div>
      })}
    </div>
  )
}

/** The public full screen: one panel at a time, on the big screen of a phone or a projector. */
export function LotteryFullscreen({ initial }: { initial: LotteryPublic[] }) {
  const { t, f } = useI18n(); const calm = useReducedMotion(); const list = usePublicLottery(initial)
  const draw = list.find((x) => x.status === 'running' || x.status === 'paused')
  const panels = useMemo(() => (draw ? ['pick', 'teams', 'list'] as const : []), [draw])
  const [panel, setPanel] = useState(0)
  useEffect(() => { if (!panels.length) return; const id = setInterval(() => setPanel((p) => (p + 1) % panels.length), 9000); return () => clearInterval(id) }, [panels.length])
  if (!draw) return (
    <div className="grid min-h-dvh place-items-center bg-[#04170d] p-6 text-center text-white">
      <div><p className="font-display text-3xl font-extrabold">{t('এখন কোনো লটারি চলছে না', 'No lottery is running right now')}</p>
        <Button asChild variant="gold" className="mt-5"><Link href="/bpl">{t('BPL-এ ফিরে যান', 'Back to BPL')}</Link></Button></div>
    </div>
  )
  const last = draw.picks[draw.picks.length - 1] ?? null
  return (
    <div className="min-h-dvh bg-[linear-gradient(160deg,#0b6e2e,#06351a_50%,#04170d)] text-white">
      <header className="flex flex-wrap items-center gap-3 border-b border-white/15 px-4 py-3">
        <LiveBadge>{draw.status === 'paused' ? t('বিরতি', 'Paused') : t('লাইভ', 'Live')}</LiveBadge>
        <h1 className="font-display text-xl font-extrabold">{draw.competition?.bn || t('দল লটারি', 'Team lottery')}</h1>
        <span className="tnum ml-auto text-white/80">{f.num(draw.picks.length)} / {f.num(draw.pool_size)}</span>
        <ShareLink />
      </header>
      <main className="mx-auto grid min-h-[70dvh] max-w-5xl content-center gap-6 p-4 sm:p-8">
        <AnimatePresence mode="wait">
          <motion.div key={panels[panel]} initial={calm ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={calm ? undefined : { opacity: 0, y: -16 }} transition={{ duration: 0.35 }}>
            {panels[panel] === 'pick' && <div className="grid justify-items-center gap-5 text-center">
              {last ? <>
                <p className="text-white/70">{t('এইমাত্র ড্রয় হলো', 'Just drawn')} · {f.num(last.draw_no)}</p>
                <p className="font-display text-[clamp(2.4rem,9vw,5.5rem)] font-extrabold leading-tight">{last.name_bn || last.name_en}</p>
                <p className="text-xl text-white/80">{label('playerRole', last.role, t)}</p>
                {last.category && <Badge tone="gold" className="text-base">{t(`ক্যাটাগরি ${last.category}`, `Category ${last.category}`)}</Badge>}
              </> : <p className="text-2xl text-white/80">{t('প্রস্তুতি চলছে…', 'Getting ready…')}</p>}
            </div>}
            {panels[panel] === 'teams' && <div className="grid gap-4 sm:grid-cols-2">{draw.teams.map((team) => {
              const c = counters(team, draw.picks)
              return <div key={team.id} className="rounded-lg border border-white/20 bg-white/5 p-5">
                <div className="flex items-center gap-3"><TeamMark name={team.name_bn || team.name_en} short={team.short_name} color={team.color} logo={mediaUrl(team.logo_url)} />
                  <span className="min-w-0 flex-1 truncate font-display text-xl font-bold">{team.name_bn || team.name_en}</span>
                  <span className="tnum text-white/70">{f.num(c.total)}/{f.num(team.cap)}</span></div>
                <ul className="mt-3 flex flex-wrap gap-2">{c.codes.map((x) => <li key={x.code} className="rounded bg-white/15 px-2 py-1 text-sm font-bold">{x.code} · {f.num(x.n)}</li>)}</ul>
              </div>
            })}</div>}
            {panels[panel] === 'list' && <div className="grid gap-2">
              <p className="mb-2 text-center text-white/70">{t('এ পর্যন্ত যারা ড্রয় হয়েছেন', 'Drawn so far')}</p>
              <ul className="grid gap-1.5 sm:grid-cols-2">{draw.picks.map((p) => {
                const team = teamOf(draw.teams, p.team_id)
                return <li key={p.draw_no} className="flex items-center gap-3 rounded border border-white/15 bg-white/5 px-3 py-2">
                  <span className="tnum w-7 text-white/60">{f.num(p.draw_no)}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{p.name_bn || p.name_en}</span>
                  {p.category && <span className="rounded bg-white/15 px-1.5 text-xs font-bold">{p.category}</span>}
                  {team && <span className="inline-block size-3 rounded-full" style={{ background: team.color }} aria-hidden />}
                </li>
              })}</ul>
            </div>}
          </motion.div>
        </AnimatePresence>
      </main>
      <nav className="flex justify-center gap-2 pb-8" aria-label={t('প্যানেল বদল', 'Change panel')}>
        {panels.map((p, n) => <button key={p} type="button" aria-pressed={panel === n} onClick={() => setPanel(n)} className={cn('size-3 rounded-full', panel === n ? 'bg-gold' : 'bg-white/30')} aria-label={t('প্যানেল', 'Panel')} />)}
      </nav>
    </div>
  )
}

function ShareLink() {
  const { t } = useI18n()
  const copy = async () => { try { await navigator.clipboard.writeText(window.location.href); toast.success(t('লিংক কপি হয়েছে', 'Link copied')) } catch { toast.error(t('কপি করা যায়নি।', 'Could not copy.')) } }
  const share = () => { if (navigator.share) void navigator.share({ title: t('লাইভ লটারি', 'Live lottery'), url: window.location.href }).catch(() => undefined); else void copy() }
  return <div className="flex gap-2"><Button size="sm" variant="onDark" onClick={share}><Share2 aria-hidden />{t('শেয়ার', 'Share')}</Button><Button size="sm" variant="onDark" onClick={copy}><Copy aria-hidden />{t('লিংক', 'Link')}</Button></div>
}

/** The finished result: the same list, but as a page of its own. */
export function LotteryResult({ result }: { result: LotteryPublic }) {
  const { t, f } = useI18n()
  return (
    <div className="shell grid gap-8 py-10 lg:grid-cols-[1fr_20rem]">
      <div>
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{t('লটারির ফল', 'The lottery result')}</h1>
        <p className="mt-2 text-muted-foreground">{result.competition?.bn} · {t(`${f.num(result.picks.length)} জন খেলোয়াড় দলে যোগ হয়েছেন`, `${result.picks.length} players have joined their teams`)}</p>
        <ul className="mt-6 grid gap-2">{result.picks.map((p) => {
          const team = teamOf(result.teams, p.team_id)
          return <li key={p.draw_no} className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-3">
            <span className="tnum w-8 text-muted-foreground">{f.num(p.draw_no)}</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{p.name_bn || p.name_en}</span>
            {p.category && <Badge tone="gold">{p.category}</Badge>}
            {team && <span className="inline-flex items-center gap-2 rounded-md px-3 py-1 font-semibold text-white" style={{ background: team.color }}>{team.name_bn || team.name_en}</span>}
          </li>
        })}</ul>
      </div>
      <aside className="grid content-start gap-3">
        {result.teams.map((team) => {
          const c = counters(team, result.picks)
          return <div key={team.id} className="rounded-lg border bg-card p-4">
            <div className="flex items-center gap-3"><TeamMark name={team.name_bn || team.name_en} short={team.short_name} color={team.color} logo={mediaUrl(team.logo_url)} />
              <span className="min-w-0 flex-1 truncate font-display text-lg font-bold">{team.name_bn || team.name_en}</span>
              <span className="tnum text-muted-foreground">{f.num(c.total)}/{f.num(team.cap)}</span></div>
            <ul className="mt-3 flex flex-wrap gap-2">{c.codes.map((x) => <li key={x.code} className="rounded bg-muted px-2 py-1 text-xs font-bold">{x.code} · {f.num(x.n)}</li>)}</ul>
          </div>
        })}
      </aside>
    </div>
  )
}
