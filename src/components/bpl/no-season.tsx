import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Empty, Panel } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'

export async function NoSeason() {
  const { t } = await getI18n()
  return <Panel><Empty title={t('এখনো কোনো BPL সিজন নেই', 'There is no BPL season yet')} action={<Button asChild><Link href="/admin/bpl/seasons">{t('প্রথম সিজন তৈরি করুন', 'Create the first season')}</Link></Button>}>{t('সিজন তৈরি হলে আবেদন, দল, সূচি ও স্কোরিং চালু করা যাবে।', 'Applications, teams, fixtures and scoring open once a season exists.')}</Empty></Panel>
}
