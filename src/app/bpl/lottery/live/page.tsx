import type { Metadata } from 'next'
import { LotteryFullscreen } from '@/components/live/lottery-public'
import { getI18n } from '@/lib/i18n-server'
import { getActiveLottery } from '@/lib/live/data'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t('লাইভ লটারি', 'Live lottery'), robots: { index: false } }
}

/** The public screen of a running draw: one panel at a time, for a phone or a projector. */
export default async function LotteryLive() {
  const [list] = await Promise.all([getActiveLottery()])
  return <LotteryFullscreen initial={list.filter((x) => x.status === 'running' || x.status === 'paused')} />
}
