import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ScoringConsole } from '@/components/admin/scoring-console'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { loadMatch } from '@/lib/scoring'

export default async function Score({ params }: { params: Promise<{ id: string }> }) {
  await requirePage('scoring.manage')
  const [{ t, f }, { id }] = await Promise.all([getI18n(), params]); const data = await loadMatch(id)
  if (!data) notFound()
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-3 flex justify-between gap-3 font-semibold text-brand"><Link href="/admin/scoring" className="hover:underline">{t('সব ম্যাচ', 'All matches')}</Link><Link href={`/matches/${id}`} className="hover:underline">{t('দর্শকের স্কোরবোর্ড', 'Public scoreboard')}</Link></div>
      <p className="mb-3 text-muted-foreground">{f.pick(data.match, 'tournament')}</p><ScoringConsole data={data} />
    </div>
  )
}
