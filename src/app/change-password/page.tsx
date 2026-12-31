import { redirect } from 'next/navigation'
import { ForcePasswordForm } from '@/components/auth/force-password-form'
import { PageHead, Panel } from '@/components/ui/display'
import { getAccess, isStaff } from '@/lib/auth'
import { getI18n } from '@/lib/i18n-server'
import { passwordChangeRequired } from '@/lib/password-security'
import { db } from '@/lib/supabase/server'

export default async function ChangePassword() {
  const [{ t }, client] = await Promise.all([getI18n(), db()])
  const { data: { user } } = await client.auth.getUser()
  if (!user) redirect('/login?next=/change-password')
  if (!passwordChangeRequired(user.app_metadata)) {
    const access = await getAccess()
    redirect(isStaff(access) ? '/admin' : '/portal')
  }
  return (
    <main className="shell max-w-xl py-12">
      <PageHead title={t('পাসওয়ার্ড পরিবর্তন করুন', 'Change password')}>
        {t('নিরাপত্তার জন্য admin-এর দেওয়া temporary password পরিবর্তন করা mandatory।', 'Changing the temporary password is mandatory for your security.')}
      </PageHead>
      <Panel><ForcePasswordForm /></Panel>
    </main>
  )
}
