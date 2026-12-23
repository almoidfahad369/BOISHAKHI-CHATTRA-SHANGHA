'use client'
import { useState, type FormEvent } from 'react'
import { joinTournament } from '@/actions/portal'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import { OPTIONS } from '@/lib/labels'

export function JoinButton({ id, name, engine }: { id: string; name: string; engine: string }) {
  const { t } = useI18n(); const { run, pending } = useAction(); const [open, setOpen] = useState(false)
  const roles = OPTIONS.playerRole.filter(([v]) => (engine === 'cricket' ? !['player', 'goalkeeper'].includes(v) : engine === 'football' ? ['player', 'goalkeeper'].includes(v) : v === 'player'))
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; run(() => joinTournament(id, v), { success: t('নিবন্ধন জমা হয়েছে। টুর্নামেন্ট অ্যাডমিন ক্যাটাগরি ঠিক করবেন।', 'Registration sent. The Tournament Admin will set your category.'), onSuccess: () => setOpen(false) }) }
  return (
    <Dialog open={open} onOpenChange={setOpen} title={t('খেলোয়াড় নিবন্ধন', 'Player registration')} description={name} trigger={<Button>{t('নাম দিন', 'Register')}</Button>}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label={t('ভূমিকা', 'Role')}>{(p) => <Select {...p} name="role">{roles.map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select>}</Field>
        {engine === 'cricket' && <div className="grid gap-4 sm:grid-cols-2"><Field label={t('ব্যাটিং', 'Batting')}>{(p) => <Select {...p} name="batting"><option value="">{t('বলতে চাই না', 'Not stated')}</option><option value={t('ডানহাতি ব্যাটার', 'Right-hand bat')}>{t('ডানহাতি', 'Right hand')}</option><option value={t('বাঁহাতি ব্যাটার', 'Left-hand bat')}>{t('বাঁহাতি', 'Left hand')}</option></Select>}</Field><Field label={t('বোলিং', 'Bowling')}>{(p) => <Input {...p} name="bowling" maxLength={60} placeholder={t('যেমন ডানহাতি পেস', 'e.g. right-arm fast')} />}</Field></div>}
        <Field label={t('আগের খেলার রেকর্ড', 'Past record')} hint={t('ঐচ্ছিক', 'Optional')}>{(p) => <Textarea {...p} name="note" rows={3} maxLength={300} />}</Field>
        <Button type="submit" loading={pending}>{t('নিবন্ধন জমা দিন', 'Submit registration')}</Button>
      </form>
    </Dialog>
  )
}
