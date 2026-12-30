'use client'
import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import { createStaff, resetUserPassword, setRole, setUserActive } from '@/actions/admin'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import type { Row } from '@/lib/utils'

export function RoleEditor({ user, roles, has, canResetPassword }: { user: { id: string; name: string; active: boolean; self: boolean }; roles: Row[]; has: number[]; canResetPassword: boolean }) {
  const { t, f } = useI18n(); const { run, pending } = useAction()
  return (
    <Dialog title={user.name} description={t('পরিবর্তন সঙ্গে সঙ্গে কার্যকর হয়।', 'Changes take effect immediately.')} trigger={<Button size="sm" variant="outline">{t('পরিচালনা', 'Manage')}</Button>}>
      <ul className="divide-y border-y">{roles.map((r) => <li key={r.id}><label className="flex items-start gap-3 py-2.5"><input type="checkbox" className="mt-1.5 size-5 accent-brand" checked={has.includes(r.id)} disabled={pending || (user.self && r.key === 'super_admin')} onChange={(e) => { const on = e.target.checked; run(() => setRole(user.id, r.id, on), { success: t('রোল হালনাগাদ হয়েছে', 'Role updated') }) }} /><span><span className="block font-semibold">{f.pick(r)}</span><span className="text-[0.95rem] text-muted-foreground">{f.pick(r, 'description')}</span></span></label></li>)}</ul>
      {canResetPassword && <form className="mt-5 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const p = String(new FormData(form).get('p')); run(() => resetUserPassword(user.id, p), { success: t('নতুন পাসওয়ার্ড চালু হয়েছে', 'New password is active'), onSuccess: () => form.reset() }) }}><Field label={t('নতুন পাসওয়ার্ড দিন', 'Set a new password')} className="flex-1">{(p) => <Input {...p} name="p" minLength={10} required autoComplete="off" />}</Field><Button type="submit" variant="outline" disabled={pending}>{t('বদলান', 'Reset')}</Button></form>}
      {!user.self && <Button className="mt-4" variant={user.active ? 'danger' : 'primary'} disabled={pending} onClick={() => run(() => setUserActive(user.id, !user.active), { success: t('হালনাগাদ হয়েছে', 'Updated') })}>{user.active ? t('অ্যাকাউন্ট বন্ধ করুন', 'Disable account') : t('অ্যাকাউন্ট চালু করুন', 'Enable account')}</Button>}
    </Dialog>
  )
}

export function StaffForm({ roles }: { roles: Row[] }) {
  const { t, f } = useI18n(); const { run, pending } = useAction(); const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen} title={t('নতুন অ্যাডমিন', 'New admin')} trigger={<Button><UserPlus aria-hidden />{t('নতুন অ্যাডমিন', 'New admin')}</Button>}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; run(() => createStaff({ name: v.name, email: v.email, mobile: v.mobile, password: v.password, roleId: Number(v.role) }), { success: t('অ্যাকাউন্ট তৈরি হয়েছে', 'Account created'), onSuccess: () => setOpen(false) }) }}>
        <Field label={t('নাম', 'Name')} required className="sm:col-span-2">{(p) => <Input {...p} name="name" required minLength={2} />}</Field><Field label={t('ইমেইল', 'Email')} required>{(p) => <Input {...p} name="email" type="email" required />}</Field><Field label={t('মোবাইল', 'Mobile')}>{(p) => <Input {...p} name="mobile" inputMode="tel" />}</Field>
        <Field label={t('রোল', 'Role')}>{(p) => <Select {...p} name="role">{roles.map((r) => <option key={r.id} value={r.id}>{f.pick(r)}</option>)}</Select>}</Field><Field label={t('প্রাথমিক পাসওয়ার্ড', 'First password')} required hint={t('কমপক্ষে ১০ অক্ষর', 'At least 10 characters')}>{(p) => <Input {...p} name="password" required minLength={10} autoComplete="off" />}</Field>
        <Button type="submit" loading={pending} className="sm:col-span-2">{t('অ্যাকাউন্ট তৈরি করুন', 'Create account')}</Button>
      </form>
    </Dialog>
  )
}
