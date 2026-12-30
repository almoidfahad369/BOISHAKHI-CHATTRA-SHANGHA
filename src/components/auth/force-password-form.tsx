'use client'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { completeForcedPasswordChange } from '@/actions/auth'
import { useI18n } from '@/components/i18n-provider'
import { useAction } from '@/components/use-action'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/form'

export function ForcePasswordForm() {
  const { t } = useI18n()
  const router = useRouter()
  const { run, pending } = useAction()
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    const password = String(values.password ?? '')
    const confirmPassword = String(values.confirmPassword ?? '')
    if (password !== confirmPassword) {
      toast.error(t('দুই ঘরের পাসওয়ার্ড এক নয়।', 'The two passwords do not match.'))
      return
    }
    run(() => completeForcedPasswordChange(password, confirmPassword), {
      success: t('পাসওয়ার্ড সফলভাবে আপডেট হয়েছে', 'Password updated successfully'),
      onSuccess: () => router.push('/login?passwordChanged=1'),
    })
  }
  return (
    <form onSubmit={submit} className="grid gap-5">
      <p className="rounded-md bg-gold/20 px-4 py-3 text-sm leading-relaxed">
        {t('আপনার অ্যাকাউন্টের পাসওয়ার্ড রিসেট করা হয়েছে। নিরাপত্তা জন্য এখন একটি নতুন পাসওয়ার্ড দিন।', 'Your password was reset by an administrator. Choose a new password to secure your account.')}
      </p>
      <Field label={t('নতুন পাসওয়ার্ড', 'New password')} hint={t('কমপক্ষে ৮ অক্ষর', 'At least 8 characters')}>
        {(p) => <Input {...p} name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" />}
      </Field>
      <Field label={t('নতুন পাসওয়ার্ড আবার লিখুন', 'Confirm new password')}>
        {(p) => <Input {...p} name="confirmPassword" type="password" required minLength={8} maxLength={72} autoComplete="new-password" />}
      </Field>
      <Button type="submit" size="lg" loading={pending}>{t('পাসওয়ার্ড আপডেট করুন', 'Update password')}</Button>
    </form>
  )
}
