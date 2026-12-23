import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHead, Panel } from '@/components/ui/display'
import { requirePage } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'

export default async function Backup() {
  await requirePage('backup.export'); const { t } = await getI18n()
  return (
    <>
      <PageHead title={t('ব্যাকআপ', 'Backup')} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title={t('সম্পূর্ণ ডেটাবেস', 'Full database')}><p className="mb-4">{t('সব সদস্য, হিসাব, টুর্নামেন্ট ও কমিটির তথ্য এক ফাইলে নামবে। এতে ব্যক্তিগত তথ্য আছে, তাই নিরাপদ জায়গায় রাখুন। ছবি ও নথি এই ফাইলে থাকে না।', 'Members, accounts, tournaments and committees in one file. It holds personal data, so store it safely. Photos and documents are not included.')}</p><Button asChild><a href="/api/export/backup" download><Download aria-hidden />{t('ব্যাকআপ নামান', 'Download backup')}</a></Button></Panel>
        <Panel title={t('আলাদা তালিকা', 'Single lists')}><p className="mb-4">{t('এক্সেলে খোলার জন্য CSV ফাইল।', 'CSV files that open in Excel.')}</p><div className="flex flex-wrap gap-2"><Button asChild variant="outline"><a href="/api/export/members" download>{t('সদস্য তালিকা', 'Members')}</a></Button><Button asChild variant="outline"><a href="/api/export/finance" download>{t('আয়-ব্যয়', 'Finance')}</a></Button></div></Panel>
      </div>
    </>
  )
}
