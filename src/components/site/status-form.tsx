'use client'
import Link from 'next/link'
import { useState, useTransition, type FormEvent } from 'react'
import { checkApplication } from '@/actions/membership'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/form'
import { WorkflowSteps } from '@/components/workflow-steps'
import type { Row } from '@/lib/utils'

export function StatusForm() {
  const { t, f } = useI18n(); const [pending, start] = useTransition(); const [row, setRow] = useState<Row | null>(null); const [error, setError] = useState('')
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget)
    start(async () => {
      const r = await checkApplication(String(d.get('no')), String(d.get('mobile')))
      setRow(r.ok ? r.data ?? null : null)
      setError(r.ok ? (r.data ? '' : t('এই আবেদন নম্বর ও মোবাইল মেলেনি। দুটোই আবার দেখে নিন।', 'No application matches that number and mobile. Check both.')) : r.error)
    })
  }
  return (
    <>
      <form onSubmit={submit} className="grid gap-5">
        <Field label={t('আবেদন নম্বর', 'Application number')}>{(p) => <Input {...p} name="no" required placeholder="APP-2026-00001" className="uppercase" />}</Field>
        <Field label={t('মোবাইল নম্বর', 'Mobile number')}>{(p) => <Input {...p} name="mobile" required inputMode="tel" placeholder="01XXXXXXXXX" />}</Field>
        <Button type="submit" loading={pending}>{t('অবস্থা দেখুন', 'Check status')}</Button>
      </form>
      <div aria-live="polite" className="mt-8">
        {error && <p className="rounded-md bg-[#d90429]/10 px-4 py-3 font-medium text-[#b00321]">{error}</p>}
        {row && <div className="rounded-lg border p-5"><h2 className="text-2xl">{f.pick(row)}</h2><p className="mb-5 text-muted-foreground">{row.application_no}, {f.date(row.created_at)}</p><WorkflowSteps status={row.status} reason={row.rejection_reason} membershipId={row.membership_id} />{row.status !== 'pending' && <Button asChild variant="outline" className="mt-5"><Link href="/login">{t('লগইন করে বিস্তারিত দেখুন', 'Log in for details')}</Link></Button>}</div>}
      </div>
    </>
  )
}
