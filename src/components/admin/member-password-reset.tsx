'use client'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { resetMemberPassword } from '@/actions/admin'
import { useI18n } from '@/components/i18n-provider'
import { useAction } from '@/components/use-action'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Textarea } from '@/components/ui/form'

export function MemberPasswordReset({ memberId, memberName, userId }: { memberId: string; memberName: string; userId: string }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const { run, pending } = useAction()
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    const password = String(values.password ?? '')
    const confirmPassword = String(values.confirmPassword ?? '')
    if (password !== confirmPassword) {
      toast.error(t('দুই ঘরের পাসওয়ার্ড এক নয়।', 'The two passwords do not match.'))
      return
    }
    run(() => resetMemberPassword(memberId, {
      password,
      confirmPassword,
      force: values.force === 'yes',
      reason: String(values.reason ?? ''),
    }), {
      success: t('পাসওয়ার্ড সফলভাবে আপডেট হয়েছে', 'Password updated successfully'),
      onSuccess: () => { setOpen(false); form.reset() },
    })
  }
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={t('পাসওয়ার্ড পরিবর্তন', 'Change password')}
      description={`${memberName} · ${userId}`}
      trigger={<Button size="sm" variant="outline">{t('Change Password', 'Change Password')}</Button>}
    >
      <form onSubmit={submit} className="grid gap-4">
        <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          {t('সব existing session logout হবে। নতুন পাসওয়ার্ড Supabase Auth-এ hashed হবে; audit-এ পাসওয়ার্ড সংরক্ষিত হবে না।', 'All existing sessions will be logged out. Supabase Auth hashes the new password; the password is never stored in the audit log.')}
        </p>
        <Field label={t('New Password', 'New Password')} hint={t('কমপক্ষে ১০ অক্ষর', 'At least 10 characters')}>
          {(p) => <Input {...p} name="password" type="password" required minLength={10} maxLength={72} autoComplete="new-password" />}
        </Field>
        <Field label={t('Confirm New Password', 'Confirm New Password')}>
          {(p) => <Input {...p} name="confirmPassword" type="password" required minLength={10} maxLength={72} autoComplete="new-password" />}
        </Field>
        <label className="flex items-start gap-3 rounded-md border px-3 py-3 text-sm">
          <input type="checkbox" name="force" value="yes" className="mt-1 size-4 accent-brand" />
          <span>{t('Force user to change password on next login', 'Force user to change password on next login')}</span>
        </label>
        <Field label={t('Reason (optional, for audit)', 'Reason (optional, for audit)')}>
          {(p) => <Textarea {...p} name="reason" maxLength={500} placeholder={t('যেমন: সদস্যের অনুরোধে পাসওয়ার্ড রিসেট', 'e.g. Password reset at member request')} />}
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>{t('Cancel', 'Cancel')}</Button>
          <Button type="submit" loading={pending}>{t('Update Password', 'Update Password')}</Button>
        </div>
      </form>
    </Dialog>
  )
}
