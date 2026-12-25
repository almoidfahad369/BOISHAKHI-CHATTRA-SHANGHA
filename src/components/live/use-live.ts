'use client'
import { useEffect, useRef, useState } from 'react'
import type { LiveSummary, LiveView } from '@/lib/live/view'
import { browserDb } from '@/lib/supabase/browser'

type Watch = { table: string; filter?: string }
/**
 * Keeps one public answer fresh: Realtime says when to look, the public API says what is true.
 * While the socket is down the answer is polled every 5 seconds, so a weak connection still follows the match.
 * A broadcast topic is used for the tables a visitor may not read: the server announces the change, the API answers it.
 */
export function useFeed<X>(url: string, initial: X, watch: Watch[], idle = 30, broadcast?: string) {
  const [data, setData] = useState(initial); const [linked, setLinked] = useState(false); const [failed, setFailed] = useState(false); const joined = useRef(false); const key = JSON.stringify(watch)
  useEffect(() => {
    let off = false; let timer: ReturnType<typeof setTimeout> | undefined; let late: ReturnType<typeof setTimeout> | undefined; let last = Date.now(); let latest = 0
    const load = async () => {
      last = Date.now(); const mine = ++latest
      try {
        const r = await fetch(url, { cache: 'no-store' }); const body = await r.json()
        if (off || mine !== latest) return
        if (body.ok) setData(body.data); setFailed(!r.ok && r.status !== 404)
      } catch { if (!off && mine === latest) setFailed(true) }
    }
    // The shared cache may hold an answer for two seconds, so a change is checked once more after that.
    const changed = () => { timer ??= setTimeout(() => { timer = undefined; void load() }, 150); clearTimeout(late); late = setTimeout(load, 3000) }
    const client = browserDb()
    const channel = broadcast
      ? client.channel(broadcast).on('broadcast', { event: 'change' }, changed)
      : (JSON.parse(key) as Watch[]).reduce((ch, w) => ch.on('postgres_changes', { event: '*', schema: 'public', ...w }, changed), client.channel(`feed:${url}`))
    channel.subscribe((status) => { const on = status === 'SUBSCRIBED'; joined.current = on; if (!off) setLinked(on); if (on) void load() })
    const tick = setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - last >= (joined.current ? idle * 1000 : 5000) - 500) void load() }, 1000)
    const back = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', back); window.addEventListener('online', back)
    return () => { off = true; clearTimeout(timer); clearTimeout(late); clearInterval(tick); document.removeEventListener('visibilitychange', back); window.removeEventListener('online', back); void client.removeChannel(channel) }
  }, [url, key, idle, broadcast])
  return { data, linked, failed }
}

export function useLive(initial: LiveView) {
  const { id, slug, scope, engine } = initial; const own = `match_id=eq.${id}`
  const watch = scope === 'bpl' ? [{ table: 'bpl_matches', filter: `id=eq.${id}` }, { table: 'bpl_innings', filter: own }, { table: 'bpl_balls', filter: own }]
    : [{ table: 'matches', filter: `id=eq.${id}` }, ...(engine === 'cricket' ? [{ table: 'innings', filter: own }, { table: 'deliveries', filter: own }] : [{ table: 'match_events', filter: own }])]
  const feed = useFeed<LiveView>(`/api/public/live/${slug}`, initial, watch); return { m: feed.data, linked: feed.linked, failed: feed.failed }
}
export const useActive = (initial: LiveSummary[]) => useFeed<LiveSummary[]>('/api/public/live/active', initial, [{ table: 'bpl_matches' }, { table: 'matches' }, { table: 'bpl_innings' }, { table: 'innings' }], 45).data
