import type { Metadata } from 'next'
import { BadgeCheck, CircleX } from 'lucide-react'
import { publicHost } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'
import { label } from '@/lib/labels'
import { adminDb } from '@/lib/supabase/server'

export const metadata: Metadata = { robots: { index: false } }

export default async function Verify({ params }: { params: Promise<{ token: string }> }) {
  const { t, f } = await getI18n(); const { token } = await params
  const client = adminDb()
  const { data: card } = /^[0-9a-f-]{36}$/.test(token) ? await client.rpc('verify_card', { p_token: token }) : { data: null }
  const photo = card ? (await client.storage.from('member-docs').createSignedUrl(card.photo_url.replace('member-docs/', ''), 300)).data?.signedUrl : null
  return (
    <div className="shell max-w-md py-10">
      {!card ? <div className="rounded-lg border-2 border-[#d90429] p-8 text-center"><CircleX className="mx-auto size-14 text-[#d90429]" aria-hidden /><h1 className="mt-3 text-3xl">{t('কার্ডটি বৈধ নয়', 'This card is not valid')}</h1><p className="mt-2 text-muted-foreground">{t('এই কিউআর কোডের সাথে কোনো অনুমোদিত সদস্য মেলেনি।', 'No approved member matches this QR code.')}</p></div> : (
        <div className="overflow-hidden rounded-lg border">
          <div className={`flex items-center gap-3 p-4 text-white ${card.valid ? 'bg-brand' : 'bg-[#d90429]'}`}>{card.valid ? <BadgeCheck className="size-8" aria-hidden /> : <CircleX className="size-8" aria-hidden />}<h1 className="text-2xl">{card.valid ? t('বৈধ সদস্য', 'Valid member') : t('সদস্যপদ নিষ্ক্রিয়', 'Membership inactive')}</h1></div>
          <div className="flex gap-5 p-5">{photo && <img src={publicHost(photo)} alt="" className="h-36 w-28 rounded-md object-cover" />}<dl className="grid content-start gap-1.5"><dd className="font-display text-2xl font-bold leading-tight">{f.pick(card)}</dd><dd className="tnum text-xl font-bold text-brand">{card.membership_id}</dd><dd>{label('membershipType', card.membership_type, t)}</dd><dd className="text-muted-foreground">{f.pick(card, 'area')}</dd><dd className="text-muted-foreground">{t('যোগদান', 'Joined')} {f.date(card.joined_date)}</dd></dl></div>
        </div>
      )}
    </div>
  )
}
