import type { Row } from '@/lib/utils'

export type Entry = { id: string; path: 'balls' | 'crease' | 'end-over' | 'events'; body: Row; done?: boolean }
export type OutboxState = { entries: Entry[]; offline: boolean; refused: string | null }
type Reply = { ok: true } | { ok: false; error: string; code?: string }
type Options = { key: string; send: (entry: Entry) => Promise<Reply>; onSent: () => void; onDropped: (error: string) => void; storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>; retryAfter?: number }
export const EMPTY: OutboxState = { entries: [], offline: false, refused: null }

/**
 * Sends scoring entries one at a time and in order. Unsent entries survive a dropped connection and a closed browser.
 * Each ball carries its own id, so sending it twice after a lost reply is harmless.
 */
export function createOutbox({ key, send, onSent, onDropped, storage, retryAfter = 4000 }: Options) {
  let state = EMPTY; let busy = false; let timer: ReturnType<typeof setTimeout> | undefined; const listeners = new Set<() => void>()
  const set = (next: Partial<OutboxState>) => {
    state = { ...state, ...next }; const waiting = state.entries.filter((e) => !e.done)
    try { if (waiting.length) storage?.setItem(key, JSON.stringify(waiting)); else storage?.removeItem(key) } catch { /* A full or blocked storage only costs the safety copy. */ }
    listeners.forEach((l) => l())
  }
  async function pump() {
    const entry = state.entries.find((e) => !e.done)
    if (busy || state.refused || !entry) return
    busy = true; clearTimeout(timer)
    try {
      const reply = await send(entry)
      if (reply.ok) {
        set({ offline: false, entries: state.entries.map((e) => (e.id === entry.id ? { ...e, done: true } : e)) }); onSent()
        // The page normally shows the saved entry within a second. After that this copy is not needed.
        setTimeout(() => set({ entries: state.entries.filter((e) => e.id !== entry.id) }), 15_000)
      } else if (state.entries.filter((e) => !e.done).length === 1 && reply.code !== 'SIGNED_OUT') { set({ offline: false, entries: state.entries.filter((e) => e.id !== entry.id) }); onDropped(reply.error); onSent() }
      else set({ offline: false, refused: reply.error })
    } catch { set({ offline: true }); timer = setTimeout(pump, retryAfter) }
    busy = false
    if (!state.offline) void pump()
  }
  return {
    get: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    start() {
      try { const saved = JSON.parse(storage?.getItem(key) ?? '[]') as Entry[]; if (saved.length && !state.entries.length) set({ entries: saved }) } catch { storage?.removeItem(key) }
      void pump()
    },
    stop: () => clearTimeout(timer),
    add(entry: Entry) { set({ entries: [...state.entries, entry] }); void pump() },
    retry() { set({ refused: null }); void pump() },
    discard() { set({ refused: null, offline: false, entries: state.entries.filter((e) => e.done) }) },
    /** After an undo or another change made on the server, sent copies must not be shown again. */
    forget() { set({ entries: state.entries.filter((e) => !e.done) }) },
  }
}
export type Outbox = ReturnType<typeof createOutbox>

/** Entries the page does not show yet. Everything up to the newest ball already on the page has landed. */
export function pendingEntries(entries: Entry[], balls: Row[], bowler: string | null): Entry[] {
  const have = new Set(balls.map((b) => b.client_uuid)); let last = -1
  entries.forEach((e, n) => { if (e.path === 'balls' && have.has(e.body.client_uuid)) last = n })
  return entries.slice(last + 1).filter((e) => !(e.done && e.path !== 'balls' && e.body.bowler_id === bowler))
}
