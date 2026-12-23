'use client'
import { useState } from 'react'
import { applyToBpl } from '@/actions/bpl'
import { PlayingFields } from '@/components/bpl/application-list'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import type { Choice } from '@/lib/admin-data'
import { prepareFile } from '@/lib/files'

export function BplApplyForm({ teams, photo }: { teams: Choice[]; photo: string | null }) {
  const { t } = useI18n(); const { run, pending } = useAction(); const [file, setFile] = useState<File>()
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const body = new FormData(e.currentTarget); run(async () => { body.delete('photo'); if (file) body.append('photo', await prepareFile(file, 1200)); return applyToBpl(body) }, { success: t('আবেদন জমা হয়েছে', 'Application sent') }) }}>
      <PlayingFields teams={teams} />
      <div className="flex items-end gap-4 sm:col-span-2">{photo && <img src={photo} alt={t('আপনার সদস্য ছবি', 'Your member photo')} className="h-24 w-20 rounded-md object-cover" />}<Field label={t('নতুন ছবি (না দিলেও চলবে)', 'New photo (optional)')} hint={t('না দিলে সদস্য কার্ডের ছবি ব্যবহার হবে', 'Otherwise the photo on your member card is used')} className="min-w-0 flex-1">{(p) => <Input {...p} name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="py-2" onChange={(e) => setFile(e.target.files?.[0])} />}</Field></div>
      <Button type="submit" size="lg" loading={pending} className="justify-self-start">{t('আবেদন জমা দিন', 'Send application')}</Button>
    </form>
  )
}
