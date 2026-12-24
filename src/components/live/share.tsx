'use client'
import { Copy, MonitorPlay, Share2 } from 'lucide-react'
import Link from 'next/link'
import { toast } from 'sonner'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import type { LiveSummary } from '@/lib/live/view'
import { lineText, versusOf } from './text'

export function Share({ m }: { m: LiveSummary }) {
  const { t, f } = useI18n(); const path = `/live/${m.slug}`; const url = () => `${window.location.origin}${path}`; const text = [versusOf(m, f, t), lineText(m, f, t)].filter(Boolean).join('. ')
  const copy = async (value: string, done: string) => { try { await navigator.clipboard.writeText(value); toast.success(done) } catch { toast.error(t('কপি করা যায়নি। ঠিকানাটি নিজে কপি করুন।', 'Could not copy. Copy the address yourself.')) } }
  const go = (href: string) => window.open(href, '_blank', 'noopener')
  const native = () => (navigator.share ? navigator.share({ title: text, url: url() }).catch(() => undefined) : copy(url(), t('লিংক কপি হয়েছে', 'Link copied')))
  const code = (origin: string) => `<iframe src="${origin}${path}/embed" title="${versusOf(m, f, t).replaceAll('"', '')}" width="100%" height="420" style="border:0" loading="lazy"></iframe>`
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" onClick={native}><Share2 aria-hidden />{t('শেয়ার', 'Share')}</Button>
      <Button size="sm" variant="outline" onClick={() => go(`https://wa.me/?text=${encodeURIComponent(`${text} ${url()}`)}`)}>WhatsApp</Button>
      <Button size="sm" variant="outline" onClick={() => go(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url())}`)}>Facebook</Button>
      <Button size="sm" variant="outline" onClick={() => copy(url(), t('লিংক কপি হয়েছে', 'Link copied'))}><Copy aria-hidden />{t('লিংক', 'Link')}</Button>
      <Dialog title={t('অন্য ওয়েবসাইটে বসান', 'Embed on another website')} trigger={<Button size="sm" variant="outline">{t('এমবেড', 'Embed')}</Button>}>
        <EmbedCode code={code} copy={(v) => copy(v, t('কোড কপি হয়েছে', 'Code copied'))} />
      </Dialog>
      <Button asChild size="sm" variant="outline"><Link href={`${path}/display`} target="_blank"><MonitorPlay aria-hidden />{t('বড় পর্দা', 'Big screen')}</Link></Button>
    </div>
  )
}
function EmbedCode({ code, copy }: { code: (origin: string) => string; copy: (v: string) => void }) {
  const { t } = useI18n(); const text = code(window.location.origin)
  return <div className="grid gap-4"><p className="text-muted-foreground">{t('এই কোড আপনার ওয়েবসাইটে বসালে স্কোর সরাসরি দেখা যাবে।', 'Paste this code into your website to show the live score.')}</p><textarea readOnly rows={4} value={text} aria-label={t('এমবেড কোড', 'Embed code')} onFocus={(e) => e.target.select()} className="w-full rounded-md border bg-muted p-3 font-mono text-sm" /><Button onClick={() => copy(text)}><Copy aria-hidden />{t('কোড কপি করুন', 'Copy code')}</Button></div>
}
