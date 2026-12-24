import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Embed } from '@/components/live/live-page'
import { getLive } from '@/lib/live/data'

export const metadata: Metadata = { robots: { index: false } }
export default async function EmbedPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ theme?: string }> }) {
  const [m, q] = await Promise.all([params.then((p) => getLive(p.slug)), searchParams]); if (!m) notFound()
  return <Embed initial={m} theme={q.theme === 'light' || q.theme === 'contrast' ? q.theme : 'dark'} />
}
