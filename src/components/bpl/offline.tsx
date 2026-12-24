'use client'
import { useEffect } from 'react'

/** Keeps the scoring screens available without a connection: public/bpl-sw.js stores the page and its scripts on the phone. */
export type ScoringPath = '/admin/bpl/scoring' | '/admin/scoring'
export function OfflineReady({ scope = '/admin/bpl/scoring' }: { scope?: ScoringPath }) {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/bpl-sw.js', { scope }).catch(() => undefined) // Private windows refuse it; scoring online still works.
  }, [scope])
  return null
}
/** Asks the worker to store the page again, so that an offline reload starts from the latest saved score. */
export const storePage = async (scope: ScoringPath) => { const r = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration(scope) : undefined; r?.active?.postMessage({ store: location.pathname }) }
