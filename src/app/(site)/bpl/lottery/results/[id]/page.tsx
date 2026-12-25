import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { LotteryResult } from '@/components/live/lottery-public'
import { getI18n } from '@/lib/i18n-server'
import { getLotteryResult } from '@/lib/live/data'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { t } = await getI18n(); const result = await getLotteryResult((await params).id)
  return { title: result ? t('লটারির ফল', 'The lottery result') : t('লটারির ফল', 'The lottery result') }
}

/** The finished result of one draw. It appears only after the Super Admin confirms it. */
export default async function Result({ params }: Props) {
  const [result] = await Promise.all([getLotteryResult((await params).id)])
  if (!result) notFound()
  return <><main id="main"><LotteryResult result={result} /></main></>
}
