'use client'
import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Gavel, Pause, Play, RotateCcw, Shuffle, TimerReset, Undo2 } from 'lucide-react'
import { auctionControl, closePlayer, openPlayer, placeBid } from '@/actions/sports'
import { ConfirmButton } from '@/components/confirm-button'
import { useI18n } from '@/components/i18n-provider'
import { LiveRefresh } from '@/components/live-refresh'
import { Button } from '@/components/ui/button'
import { Avatar, Badge, Empty, LiveBadge, TeamMark } from '@/components/ui/display'
import { Input, Select } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import type { AuctionData } from '@/lib/auction'
import { label } from '@/lib/labels'
import { cn, type Row } from '@/lib/utils'

function useCountdown(endsAt: string | null | undefined, serverNow: number, frozen: number | null) {
  const [offset] = useState(() => serverNow - Date.now()); const [now, setNow] = useState(serverNow)
  useEffect(() => { const i = setInterval(() => setNow(Date.now() + offset), 200); return () => clearInterval(i) }, [offset])
  return frozen ?? (endsAt ? Math.max(0, Math.ceil((Date.parse(endsAt) - now) / 1000)) : null)
}

export function AuctionRoom({ data, control, myTeams }: { data: AuctionData; control: boolean; myTeams: string[] }) {
  const { t, f } = useI18n(); const { run, pending } = useAction(); const still = useReducedMotion()
  const { tournament: tr, state, teams, players, bids } = data
  const id = tr.id as string
  const player = players.find((p) => p.id === state?.current_player_id); const leader = teams.find((x) => x.id === state?.current_team_id)
  const queue = players.filter((p) => ['available', 'unsold'].includes(p.status) && p.id !== player?.id)
  const fresh = queue.filter((p) => p.status === 'available')
  const [pick, setPick] = useState(''); const [custom, setCustom] = useState('')
  const next = pick && queue.some((p) => p.id === pick) ? pick : fresh[0]?.id ?? queue[0]?.id ?? ''
  const paused = state?.status === 'paused'
  const seconds = useCountdown(state?.ends_at, data.serverNow, paused ? state?.seconds_left ?? 0 : null)
  const price = player ? state?.current_bid ?? player.base_price : 0
  const nextBid = player ? (state?.current_bid == null ? player.base_price : state.current_bid + tr.bid_increment) : 0
  const history = bids.filter((b) => b.player_id === player?.id); const team = useMemo(() => new Map(teams.map((x) => [x.id as string, x])), [teams])
  const sold = players.filter((p) => p.status === 'sold'); const result = !player ? state?.last_result : null
  const canBid = (x: Row, amount: number) => !!player && state?.status === 'live' && (seconds ?? 0) > 0 && x.id !== leader?.id && x.remaining >= amount && x.squad_count < tr.squad_max
  const bid = (x: Row, amount: number) => run(() => placeBid(id, x.id, amount), { onSuccess: () => setCustom('') })
  const act = (action: string) => run(() => auctionControl(id, action))
  const amount = Number(custom) || nextBid
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
      <LiveRefresh tables={['auction_state', 'auction_bids', 'tournament_players']} filter={`tournament_id=eq.${id}`} poll={player ? 6 : 15} />
      <div className="grid content-start gap-5">
        <section className="relative min-h-80 overflow-hidden rounded-lg border bg-[linear-gradient(135deg,#10301e,#0a2416_55%)]" aria-label={t('নিলাম মঞ্চ', 'Auction stage')}>
          <AnimatePresence mode="wait">
            {player ? (
              <motion.div key={player.id} initial={still ? false : { opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.3 }} className="grid gap-6 p-5 sm:grid-cols-[13rem_1fr] sm:p-7">
                <Avatar src={player.media} name={f.pick(player)} color={leader?.color} className="aspect-[4/5] h-auto w-32 rounded-lg text-7xl sm:w-full" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">{paused ? <Badge tone="gold">{t('বিরতি', 'Paused')}</Badge> : <LiveBadge>{t('নিলাম চলছে', 'On the block')}</LiveBadge>}<Badge tone="gold">{t('ক্যাটাগরি', 'Category')} {label('playerCategory', player.category, t)}</Badge></div>
                  <h2 className="mt-2 text-4xl leading-tight sm:text-5xl">{f.pick(player)}</h2>
                  <p className="mt-1 text-muted-foreground">{[label('playerRole', player.role, t), player.batting_style, player.bowling_style, player.career_note].filter(Boolean).join(', ')}</p>
                  <div className="mt-5 grid grid-cols-[1fr_auto] items-end gap-4 border-t pt-5">
                    <div aria-live="polite"><p className="text-muted-foreground">{state?.current_bid == null ? t('ভিত্তিমূল্য', 'Base price') : t('বর্তমান বিড', 'Current bid')}</p>
                      <motion.p key={price} initial={still ? false : { scale: 1.18 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 24 }} className="tnum origin-left text-6xl font-extrabold leading-none text-gold sm:text-7xl">{f.money(price)}</motion.p>
                      {leader ? <p className="mt-3 flex items-center gap-2.5 text-xl font-bold"><TeamMark name={f.pick(leader)} short={leader.short_name} color={leader.color} logo={leader.media} className="size-9 text-[0.8rem]" />{f.pick(leader)}</p> : <p className="mt-3 text-muted-foreground">{t('প্রথম বিডের অপেক্ষা', 'Waiting for the first bid')}</p>}</div>
                    <div className="text-center" role="timer" aria-label={t('বাকি সময়', 'Time left')}><p className={cn('tnum text-6xl font-extrabold leading-none sm:text-7xl', (seconds ?? 0) <= 5 && !paused ? 'text-[#ff5a6e]' : '')}>{f.num(seconds ?? 0)}</p><p className="mt-1 text-[0.95rem] text-muted-foreground">{t('সেকেন্ড', 'seconds')}</p></div>
                  </div>
                </div>
              </motion.div>
            ) : result ? (
              <motion.div key={result.at} initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid min-h-80 place-items-center p-7 text-center" aria-live="assertive">
                <div><motion.p initial={still ? false : { scale: 2.4, rotate: -18, opacity: 0 }} animate={{ scale: 1, rotate: -5, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }} className={cn('mx-auto inline-block rounded-lg border-4 px-7 pb-1 pt-3 font-display text-5xl font-extrabold sm:text-6xl', result.sold ? 'border-[#4fd07d] text-[#8be8ab]' : 'border-[#ff5a6e] text-[#ff9aa6]')}>{result.sold ? t('বিক্রীত', 'SOLD') : t('অবিক্রীত', 'UNSOLD')}</motion.p>
                  <h2 className="mt-7 text-4xl">{f.pick(result)}</h2>{result.sold && <p className="mt-2 text-2xl">{f.pick(result, 'team')} <span className="tnum font-extrabold text-gold">{f.money(result.price)}</span></p>}</div>
              </motion.div>
            ) : <Empty key="idle" title={state?.status === 'ended' || !queue.length && sold.length ? t('নিলাম শেষ হয়েছে', 'The auction has ended') : t('নিলাম শুরুর অপেক্ষা', 'Waiting for the auction to begin')}>{!sold.length ? t('শুরু হলে এই পাতা নিজে থেকেই হালনাগাদ হবে।', 'This page updates by itself when it starts.') : t(`${f.num(sold.length)} জন খেলোয়াড় দল পেয়েছেন।`, `${sold.length} players have found a team.`)}</Empty>}
          </AnimatePresence>
        </section>

        {(control || myTeams.length > 0) && player && (
          <section className="rounded-lg border bg-card p-4 sm:p-5" aria-label={t('বিড দিন', 'Place a bid')}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h3 className="text-xl">{t('বিড', 'Bid')} <span className="tnum text-gold">{f.money(amount)}</span></h3>
              <span className="flex items-center gap-2">{[nextBid, nextBid + tr.bid_increment, nextBid + tr.bid_increment * 3].map((a) => <Button key={a} size="sm" variant={amount === a ? 'primary' : 'outline'} onClick={() => setCustom(String(a))}>{f.money(a)}</Button>)}<Input type="number" inputMode="numeric" aria-label={t('অন্য মূল্য', 'Other amount')} value={custom} min={nextBid} step={tr.bid_increment} onChange={(e) => setCustom(e.target.value)} className="min-h-9 w-24" /></span></div>
            <div className="grid gap-2 sm:grid-cols-2">{teams.filter((x) => control || myTeams.includes(x.id)).map((x) => <button key={x.id} type="button" disabled={pending || !canBid(x, amount)} onClick={() => bid(x, amount)} className="flex min-h-14 items-center gap-3 rounded-md border-2 px-3 text-left font-semibold transition-transform enabled:hover:brightness-125 enabled:active:translate-y-px disabled:opacity-40" style={{ borderColor: x.color, background: `${x.color}40` }}><TeamMark name={f.pick(x)} short={x.short_name} color={x.color} logo={x.media} className="size-9 text-[0.8rem]" /><span className="min-w-0 flex-1 truncate">{f.pick(x)}</span>{x.id === leader?.id ? <Badge tone="gold">{t('এগিয়ে', 'Leading')}</Badge> : <Gavel className="size-5" aria-hidden />}</button>)}</div>
          </section>
        )}

        {control && (
          <section className="rounded-lg border bg-card p-4 sm:p-5" aria-label={t('নিলাম পরিচালনা', 'Auctioneer controls')}>
            {player ? (
              <div className="flex flex-wrap gap-2">
                <Button size="lg" variant="gold" disabled={!leader || pending} onClick={() => run(() => closePlayer(id, true))}><Gavel aria-hidden />{t('বিক্রীত ঘোষণা', 'Sold')}</Button>
                <Button size="lg" variant="danger" disabled={!!leader || pending} onClick={() => run(() => closePlayer(id, false))}>{t('অবিক্রীত', 'Unsold')}</Button>
                <span className="flex flex-wrap gap-2 sm:ml-auto">{paused ? <Button variant="outline" onClick={() => act('resume')} disabled={pending}><Play aria-hidden />{t('চালু', 'Resume')}</Button> : <Button variant="outline" onClick={() => act('pause')} disabled={pending}><Pause aria-hidden />{t('বিরতি', 'Pause')}</Button>}<Button variant="outline" onClick={() => act('extend')} disabled={pending}><TimerReset aria-hidden />{t('সময় বাড়ান', 'Reset timer')}</Button><Button variant="outline" onClick={() => act('cancel_bid')} disabled={pending || !leader}><Undo2 aria-hidden />{t('শেষ বিড বাতিল', 'Cancel last bid')}</Button></span>
              </div>
            ) : (
              <div className="flex flex-wrap items-end gap-2">
                <label className="min-w-56 flex-1"><span className="mb-1 block font-medium">{t('পরবর্তী খেলোয়াড়', 'Next player')}</span><Select value={next} onChange={(e) => setPick(e.target.value)} disabled={!queue.length}>{!queue.length && <option value="">{t('কেউ বাকি নেই', 'Nobody left')}</option>}{queue.map((p) => <option key={p.id} value={p.id}>{f.pick(p)}, {label('playerCategory', p.category, t)}, {f.money(p.base_price)}{p.status === 'unsold' ? ` (${t('অবিক্রীত', 'unsold')})` : ''}</option>)}</Select></label>
                <Button variant="outline" size="icon" className="size-11" aria-label={t('দৈবচয়নে বাছাই', 'Pick at random')} disabled={!queue.length} onClick={() => { const from = fresh.length ? fresh : queue; setPick(from[Math.floor(Math.random() * from.length)].id) }}><Shuffle aria-hidden /></Button>
                <Button variant="gold" disabled={!next || pending} loading={pending} onClick={() => run(() => openPlayer(id, next), { onSuccess: () => setPick('') })}>{t('নিলামে তুলুন', 'Open bidding')}</Button>
                {state?.last_result && <Button variant="outline" onClick={() => act('undo_last')} disabled={pending}><RotateCcw aria-hidden />{t('শেষ ফল বাতিল', 'Undo last result')}</Button>}
                {state && state.status !== 'ended' && <ConfirmButton size="md" title={t('নিলাম শেষ করবেন?', 'End the auction?')} body={t('পরে চাইলে আবার খেলোয়াড় তুলে নিলাম চালু করতে পারবেন।', 'You can still open more players later.')} confirm={t('নিলাম শেষ করুন', 'End auction')} action={() => auctionControl(id, 'end')}>{t('নিলাম শেষ', 'End auction')}</ConfirmButton>}
              </div>
            )}
          </section>
        )}
        <div className="grid gap-5 md:grid-cols-2">
          <section className="rounded-lg border bg-card p-5"><h3 className="text-xl">{player ? t('বিডের ইতিহাস', 'Bid history') : t('সর্বশেষ বিক্রি', 'Recent sales')}</h3>
            {player ? (history.length ? <ol className="mt-2 divide-y">{history.map((b, i) => <li key={b.id} className={cn('flex justify-between gap-3 py-2', i > 0 && 'text-muted-foreground')}><span className="truncate">{f.pick(team.get(b.team_id))}</span><span className="tnum font-bold">{f.money(b.amount)}</span></li>)}</ol> : <p className="mt-2 text-muted-foreground">{t('এখনো কোনো বিড আসেনি।', 'No bids yet.')}</p>)
              : sold.length ? <ol className="mt-2 divide-y">{[...sold].sort((a, b) => b.sold_price - a.sold_price).slice(0, 8).map((p) => <li key={p.id} className="flex justify-between gap-3 py-2"><span className="min-w-0"><span className="block truncate font-semibold">{f.pick(p)}</span><span className="text-[0.95rem] text-muted-foreground">{f.pick(team.get(p.team_id))}</span></span><span className="tnum font-bold text-gold">{f.money(p.sold_price)}</span></li>)}</ol> : <p className="mt-2 text-muted-foreground">{t('এখনো কেউ বিক্রি হননি।', 'Nobody has been sold yet.')}</p>}
          </section>
          <section className="rounded-lg border bg-card p-5"><h3 className="text-xl">{t('অপেক্ষমাণ খেলোয়াড়', 'Players in the queue')} <span className="tnum text-muted-foreground">{f.num(queue.length)}</span></h3>
            {queue.length ? <ol className="mt-2 max-h-80 divide-y overflow-y-auto">{queue.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0"><span className="block truncate font-semibold">{f.pick(p)}</span><span className="text-[0.95rem] text-muted-foreground">{label('playerRole', p.role, t)}, {t('ক্যাটাগরি', 'category')} {label('playerCategory', p.category, t)}{p.status === 'unsold' && `, ${t('অবিক্রীত', 'unsold')}`}</span></span><span className="tnum text-muted-foreground">{f.money(p.base_price)}</span></li>)}</ol> : <p className="mt-2 text-muted-foreground">{t('তালিকায় আর কেউ নেই।', 'Nobody is left in the queue.')}</p>}
          </section>
        </div>
      </div>
      <aside className="grid content-start gap-3" aria-label={t('দলের পার্স', 'Team purses')}>
        {teams.map((x) => { const squad = players.filter((p) => p.team_id === x.id); return (
          <details key={x.id} className={cn('group rounded-lg border-2 bg-card p-4', x.id === leader?.id ? 'border-gold' : 'border-border')}>
            <summary className="list-none [&::-webkit-details-marker]:hidden"><span className="flex items-center gap-3"><TeamMark name={f.pick(x)} short={x.short_name} color={x.color} logo={x.media} /><span className="min-w-0 flex-1"><span className="block truncate font-display text-lg font-bold">{f.pick(x)}</span><span className="text-[0.95rem] text-muted-foreground">{t('স্কোয়াড', 'Squad')} {f.num(x.squad_count)}/{f.num(tr.squad_max)}</span></span></span>
              <span className="mt-3 flex items-baseline justify-between"><span className="text-[0.95rem] text-muted-foreground">{t('অবশিষ্ট পার্স', 'Purse left')}</span><span className="tnum text-2xl font-extrabold">{f.money(x.remaining)}</span></span>
              <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-muted"><span className="block h-full origin-left rounded-full bg-gold transition-transform duration-500" style={{ transform: `scaleX(${x.purse ? Math.max(0, x.remaining / x.purse) : 0})` }} /></span></summary>
            {squad.length ? <ul className="mt-3 divide-y border-t">{squad.map((p) => <li key={p.id} className="flex justify-between gap-3 py-1.5"><span className="truncate">{f.pick(p)}</span><span className="tnum text-gold">{f.money(p.sold_price)}</span></li>)}</ul> : <p className="mt-3 border-t pt-2 text-muted-foreground">{t('স্কোয়াড খালি', 'No players yet')}</p>}
          </details>) })}
        {!teams.length && <p className="rounded-lg border p-5 text-muted-foreground">{t('এখনো কোনো দল যোগ হয়নি।', 'No teams have been added yet.')}</p>}
      </aside>
    </div>
  )
}
