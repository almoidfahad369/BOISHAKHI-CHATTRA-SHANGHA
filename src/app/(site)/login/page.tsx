import type { Metadata } from 'next'
import { LoginForm } from '@/components/site/login-form'
import { IS_DEMO } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'

export async function generateMetadata(): Promise<Metadata> { return { title: (await getI18n()).t('লগইন', 'Log in') } }
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; passwordChanged?: string }> }) {
  const { t } = await getI18n(); const { next, passwordChanged } = await searchParams
  return (
    <div className="shell grid max-w-5xl items-center gap-10 py-12 md:grid-cols-2">
      <div className="hidden justify-items-center rounded-lg bg-brand-deep p-10 text-center text-white md:grid"><img src="/images/logo.png" alt="" width={220} height={220} /><p className="mt-6 font-display text-3xl font-bold">{t('ঐক্য - ক্রীড়া - শক্তি', 'Unity - Sports - Strength')}</p></div>
      <div>
        {passwordChanged === '1' && <p role="status" className="mb-5 rounded-md bg-[#0b6e2e]/10 px-4 py-3 font-medium text-[#0a5a26]">{t('পাসওয়ার্ড সফলভাবে আপডেট হয়েছে। নতুন পাসওয়ার্ড দিয়ে login করুন।', 'Password updated successfully. Log in with your new password.')}</p>}
        <LoginForm next={next && /^\/(?![/\\])/.test(next) ? next : null} demo={IS_DEMO} />
      </div>
    </div>
  )
}
