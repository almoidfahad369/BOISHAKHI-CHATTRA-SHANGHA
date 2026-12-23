'use client'
import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { browserDb } from '@/lib/supabase/browser'

/**
 * Re-renders the page when watched rows change (Supabase Realtime).
 * A slow poll covers weak mobile connections where the socket cannot stay open.
 */
export function LiveRefresh({ tables, filter, poll = 20 }: { tables: string[]; filter?: string; poll?: number }) {
  const router = useRouter()
  const last = useRef(0)
  const key = tables.join(',')
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      // A refresh that fails while offline would make Next reload the whole page.
      if (timer || !navigator.onLine) return
      timer = setTimeout(() => { timer = undefined; last.current = Date.now(); router.refresh() }, Math.max(80, 350 - (Date.now() - last.current)))
    }
    const client = browserDb()
    let channel = client.channel(`live:${key}:${filter ?? 'all'}`)
    for (const table of key.split(',')) channel = channel.on('postgres_changes', { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) }, refresh)
    // Joining (or rejoining after a dropped connection) catches up on anything missed in between.
    channel.subscribe((status) => { if (status === 'SUBSCRIBED') refresh() })
    const interval = setInterval(() => document.visibilityState === 'visible' && refresh(), poll * 1000)
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearTimeout(timer); clearInterval(interval); document.removeEventListener('visibilitychange', onVisible); void client.removeChannel(channel) }
  }, [key, filter, poll, router])
  return null
}
