import type { Metadata } from 'next'
import { StatusForm } from '@/components/site/status-form'
import { PageHead } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('আবেদনের অবস্থা', 'Application status') } }
export default async function Status() {
  const { t } = await getI18n()
  return <div className="shell max-w-xl py-10"><PageHead title={t('আবেদনের অবস্থা', 'Application status')}>{t('আবেদন নম্বর ও মোবাইল নম্বর দিন।', 'Enter your application number and mobile number.')}</PageHead><StatusForm /></div>
}
