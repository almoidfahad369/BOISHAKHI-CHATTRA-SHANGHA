import { MemberCard } from '@/components/member-card'
import { PageHead } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'
import { cardData } from '@/lib/member-card'
import { requireMember } from '@/lib/portal'
import { db } from '@/lib/supabase/server'

export default async function Card() {
  const [{ t }, { member }] = await Promise.all([getI18n(), requireMember()])
  const { data: area } = await (await db()).from('areas').select('*').eq('id', member.area_id).maybeSingle()
  return <><PageHead title={t('সদস্য কার্ড', 'Member card')}>{t('মাঠ বা অনুষ্ঠানের গেটে কিউআর স্ক্যান করলে আপনার সদস্যপদ যাচাই হবে।', 'Scanning the QR code at a gate confirms your membership.')}</PageHead><MemberCard card={await cardData(member, area)} /></>
}
