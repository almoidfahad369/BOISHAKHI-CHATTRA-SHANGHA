import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AuctionRoom } from '@/components/sports/auction-room'
import { loadAuction } from '@/lib/auction'
import { can, getAccess } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('খেলোয়াড় নিলাম', 'Player auction') } }
export default async function Auction({ params }: { params: Promise<{ id: string }> }) {
  const { t, f } = await getI18n(); const [data, access] = await Promise.all([loadAuction((await params).id), getAccess()])
  if (!data) notFound()
  return (
    <div className="stadium min-h-[80dvh]"><div className="shell py-7">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><Link href={`/tournaments/${data.tournament.id}`} className="font-medium text-muted-foreground underline-offset-4 hover:underline">{f.pick(data.tournament)}</Link><h1 className="text-4xl">{t('খেলোয়াড় নিলাম', 'Player auction')}</h1></div>{can(access, 'auction.manage') && <p className="text-muted-foreground">{t('আপনি নিলাম পরিচালক হিসেবে আছেন', 'You are running this auction')}</p>}</div>
      <AuctionRoom data={data} control={can(access, 'auction.manage')} myTeams={access ? data.teams.filter((x) => x.owner_user_id === access.id).map((x) => x.id as string) : []} />
    </div></div>
  )
}
