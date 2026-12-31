'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition, type FormEvent } from 'react'
import { login } from '@/actions/auth'
import { useI18n } from '@/components/i18n-provider'
import { postLoginPath } from '@/lib/auth-redirect'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/form'

export function LoginForm({ next, demo }: { next: string | null; demo: boolean }) {
  const { t } = useI18n(); const router = useRouter()
  const [error, setError] = useState(''); const [pending, start] = useTransition()
  const signIn = (id: string, password: string) => start(async () => {
    setError('')
    const r = await login(id, password)
    if (!r.ok) { setError(r.error); return }
    if (r.data?.passwordChangeRequired) { router.push('/change-password'); router.refresh(); return }
    router.push(postLoginPath(next, r.data?.staff === true)); router.refresh()
  })
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const d = new FormData(e.currentTarget); signIn(String(d.get('id')), String(d.get('password'))) }
  return (
    <div>
      <h1 className="text-4xl">{t('লগইন', 'Log in')}</h1>
      <form onSubmit={submit} className="mt-6 grid gap-5">
        <Field label={t('মোবাইল নম্বর বা ইমেইল', 'Mobile number or email')}>{(p) => <Input {...p} name="id" required autoComplete="username" placeholder="01XXXXXXXXX" />}</Field>
        <Field label={t('পাসওয়ার্ড', 'Password')} hint={t('ভুলে গেলে ক্লাব কার্যালয়ে জানান, নতুন পাসওয়ার্ড দেওয়া হবে।', 'If you forgot it, ask the club office for a new one.')}>{(p) => <Input {...p} name="password" type="password" required autoComplete="current-password" />}</Field>
        {error && <p role="alert" className="rounded-md bg-[#d90429]/10 px-4 py-3 font-medium text-[#b00321]">{error}</p>}
        <Button type="submit" size="lg" loading={pending}>{t('লগইন করুন', 'Log in')}</Button>
      </form>
      <p className="mt-5">{t('এখনো সদস্য নন?', 'Not a member yet?')} <Link href="/register" className="font-semibold text-brand underline underline-offset-4">{t('আবেদন করুন', 'Apply')}</Link></p>
      {demo && <div className="mt-6 rounded-lg bg-muted p-4"><p className="mb-2 font-semibold">{t('ডেমো অ্যাকাউন্ট দিয়ে দেখুন', 'Try a demo account')}</p><div className="flex flex-wrap gap-2">{([['super@demo.local', t('সুপার অ্যাডমিন', 'Super Admin')], ['member@demo.local', t('মেম্বার অ্যাডমিন', 'Member Admin')], ['tournament@demo.local', t('টুর্নামেন্ট অ্যাডমিন', 'Tournament Admin')], ['finance@demo.local', t('ফাইন্যান্স অ্যাডমিন', 'Finance Admin')], ['bpl@demo.local', t('BPL অ্যাডমিন', 'BPL Admin')], ['scorer@demo.local', t('ম্যাচ স্কোরার', 'Match Scorer')], ['01700000000', t('সাধারণ সদস্য', 'Member')], ['01700000033', t('প্রত্যাখ্যাত আবেদনকারী', 'Rejected applicant')]] as const).map(([id, l]) => <Button key={id} size="sm" variant="outline" disabled={pending} onClick={() => signIn(id, 'demo12345')}>{l}</Button>)}</div></div>}
    </div>
  )
}
