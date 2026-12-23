import type { Metadata } from 'next'
import { LoginForm } from '@/components/site/login-form'
import { IS_DEMO } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('লগইন', 'Log in') } }
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { t } = await getI18n(); const { next } = await searchParams
  return (
    <div className="shell grid max-w-5xl items-center gap-10 py-12 md:grid-cols-2">
      <div className="hidden justify-items-center rounded-lg bg-brand-deep p-10 text-center text-white md:grid"><img src="/images/logo.png" alt="" width={220} height={220} /><p className="mt-6 font-display text-3xl font-bold">{t('ঐক্য - ক্রীড়া - শক্তি', 'Unity - Sports - Strength')}</p></div>
      <LoginForm next={next && /^\/(?![/\\])/.test(next) ? next : null} demo={IS_DEMO} />
    </div>
  )
}
