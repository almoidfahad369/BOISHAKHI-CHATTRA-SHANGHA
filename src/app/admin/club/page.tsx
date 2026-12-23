import { ClubForm } from '@/components/admin/club-form'
import { PageHead, Panel } from '@/components/ui/display'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'

export default async function Club() {
  await requirePage('club.manage', 'content.manage'); const { t } = await getI18n(); const { data } = await (await db()).from('club_profile').select('*').maybeSingle()
  return <><PageHead title={t('ক্লাব পরিচিতি', 'Club profile')}>{t('এই তথ্য হোম পাতা, পরিচিতি ও ফুটারে দেখা যায়।', 'Shown on the home page, About page and footer.')}</PageHead><Panel><ClubForm value={data ?? {}} /></Panel></>
}
