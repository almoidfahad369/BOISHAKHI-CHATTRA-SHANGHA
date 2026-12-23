import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { OfflineReady } from '@/components/bpl/offline'

/** Installable on a phone, so a scorer can open it from the home screen. */
export const metadata: Metadata = { manifest: '/bpl-scoring.webmanifest', appleWebApp: { capable: true, title: 'BPL' } }
export default function ScoringLayout({ children }: { children: ReactNode }) { return <><OfflineReady />{children}</> }
