import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { LivePage } from '@/components/live/live-page'
import { lineText, versusOf } from '@/components/live/text'
import { getI18n } from '@/lib/i18n-server'
import { getLive } from '@/lib/live/data'

type Props = { params: Promise<{ slug: string }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { t, f } = await getI18n(); const m = await getLive((await params).slug); if (!m) return {}
  const title = versusOf(m, f, t); const description = lineText(m, f, t) || (m.at ? f.dateTime(m.at) : f.pick({ x_bn: m.competition.bn, x_en: m.competition.en }, 'x'))
  return { title, description, alternates: { canonical: `/live/${m.slug}` }, openGraph: { title, description, url: `/live/${m.slug}`, images: ['/images/logo.png'] } }
}
export default async function Live({ params }: Props) {
  const [{ t }, m] = await Promise.all([getI18n(), getLive((await params).slug)]); if (!m) notFound()
  const home = m.scope === 'bpl' ? (m.seasonId ? `/bpl?season=${m.seasonId}&tournament=${m.competition.id}` : '/bpl') : `/tournaments/${m.competition.id}`
  return <LivePage initial={m} fixtures={<p className="mt-8"><Link href={home} className="font-semibold text-primary underline-offset-4 hover:underline">{t('সূচি, পয়েন্ট টেবিল ও দল দেখুন', 'Fixtures, points table and teams')}</Link></p>} />
}
