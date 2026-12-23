'use client'
import { useState } from 'react'
import { ImageUp, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'
import { uploadMedia } from '@/actions/admin'
import { useI18n } from '@/components/i18n-provider'
import { mediaUrl } from '@/lib/env'
import { prepareFile } from '@/lib/files'

export function ImageInput({ id, value, onChange }: { id: string; value: string; onChange: (path: string) => void }) {
  const { t } = useI18n(); const [busy, setBusy] = useState(false)
  const upload = async (file?: File) => {
    if (!file) return
    setBusy(true)
    try { const body = new FormData(); body.append('file', await prepareFile(file, 1600)); const r = await uploadMedia(body); if (r.ok) onChange(r.data!); else toast.error(r.error) } catch { toast.error(t('ছবিটি আপলোড হয়নি। JPG বা PNG দিয়ে আবার চেষ্টা করুন।', 'The photo was not uploaded. Try again with a JPG or PNG.')) }
    setBusy(false)
  }
  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id} className="flex min-h-20 flex-1 cursor-pointer items-center gap-3 rounded-md border border-dashed p-3 hover:bg-muted">{value ? <img src={mediaUrl(value)!} alt="" className="h-16 w-24 rounded-md object-cover" /> : <ImageUp className="size-7 text-muted-foreground" aria-hidden />}<span>{busy ? t('আপলোড হচ্ছে', 'Uploading') : value ? t('ছবি বদলান', 'Replace photo') : t('ছবি বাছাই করুন', 'Choose a photo')}</span>{busy && <Loader2 className="size-5 animate-spin" aria-hidden />}</label>
      <input id={id} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} />
      {value && <button type="button" onClick={() => onChange('')} className="grid size-11 place-items-center rounded-md border hover:bg-muted" aria-label={t('ছবি সরান', 'Remove photo')}><X className="size-4" /></button>}
    </div>
  )
}
