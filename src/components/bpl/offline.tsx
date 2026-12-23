'use client'
import { useEffect } from 'react'

/** Keeps the scoring screen available without a connection: public/bpl-sw.js stores the page and its scripts on the phone. */
export function OfflineReady() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/bpl-sw.js', { scope: '/admin/bpl/scoring' }).catch(() => undefined) // Private windows refuse it; scoring online still works.
  }, [])
  return null
}
/** Asks the worker to store the page again, so that an offline reload starts from the latest saved score. */
export const storePage = async () => { const r = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/admin/bpl/scoring') : undefined; r?.active?.postMessage({ store: location.pathname }) }
