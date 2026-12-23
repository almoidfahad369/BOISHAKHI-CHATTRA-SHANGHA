import type { Metadata } from 'next'
import Link from 'next/link'
import { RegisterForm } from '@/components/site/register-form'
import { PageHead } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'
import { db } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('সদস্যপদের আবেদন', 'Membership application') } }

export default async function Register() {
  const { t } = await getI18n()
  const { data: areas } = await (await db()).from('areas').select('id, name_bn, name_en, is_other').eq('is_active', true).order('sort_order')
  return (
    <div className="shell max-w-4xl py-10">
      <PageHead title={t('সদস্যপদের আবেদন', 'Membership application')}>{t('আগেই আবেদন করেছেন?', 'Already applied?')} <Link href="/register/status" className="font-semibold text-brand underline underline-offset-4">{t('অবস্থা দেখুন', 'Check your status')}</Link></PageHead>
      <RegisterForm areas={areas ?? []} />
    </div>
  )
}
