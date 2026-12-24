import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import QRCode from 'qrcode'
import { Display, type Preset } from '@/components/live/display'
import { versusOf } from '@/components/live/text'
import { getI18n } from '@/lib/i18n-server'
import { getLive, getSponsors, getStandings } from '@/lib/live/data'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ preset?: string; qr?: string; bg?: string }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> { const { t, f } = await getI18n(); const m = await getLive((await params).slug); return { title: m ? versusOf(m, f, t) : undefined, robots: { index: false } } }

export default async function Screen({ params, searchParams }: Props) {
  const [m, q, h] = await Promise.all([params.then((p) => getLive(p.slug)), searchParams, headers()]); if (!m) notFound()
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`; const kind = m.scope === 'bpl' ? 'bpl' : m.engine === 'football' ? 'football' : null
  const [sponsors, table, qr] = await Promise.all([getSponsors(m.scope === 'bpl' ? 'bpl' : 'tournaments'), kind ? getStandings(kind, m.competition.id) : [], QRCode.toDataURL(`${origin}/live/${m.slug}`, { margin: 1, width: 480 })])
  // One table at most: the group in which one of these teams plays.
  const group = table.find((x) => x.team === m.a?.id || x.team === m.b?.id)?.group
  return <Display initial={m} sponsors={sponsors} table={table.filter((x) => x.group === group)} qr={qr} preset={(['scoreboard', 'broadcast', 'minimal'].includes(q.preset ?? '') ? q.preset : 'scoreboard') as Preset} showQr={q.qr === '1'} green={q.bg === 'green'} />
}
