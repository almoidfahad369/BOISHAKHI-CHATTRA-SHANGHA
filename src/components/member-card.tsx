'use client'
import { useRef, useState } from 'react'
import { Download, FileDown } from 'lucide-react'
import { toast } from 'sonner'
import type { CardData } from '@/lib/member-card'
import { label } from '@/lib/labels'
import { useI18n } from './i18n-provider'
import { Button } from './ui/button'

const W = 1012; const H = 638

/** Drawn at 300 dpi of a standard 85.6 x 54 mm card, then scaled down for the screen. */
function Front({ c }: { c: CardData }) {
  const { t, f } = useI18n()
  return (
    <div style={{ width: W, height: H }} className="relative flex flex-col overflow-hidden bg-white text-[#10231a]">
      <div className="flex items-center gap-6 bg-[#0b6e2e] px-9 py-5 text-white"><img src="/images/logo.png" alt="" width={112} height={112} /><div><p className="font-display text-[54px] font-extrabold leading-none">বৈশাখী ছাত্র সংঘ</p><p className="mt-2 text-[27px] leading-tight">BOISHAKHI CHHATRA SHANGHA</p></div></div>
      <div className="flex flex-1 items-center gap-9 px-9">
        {c.photo && <img src={c.photo} alt="" style={{ width: 236, height: 300 }} className="rounded-xl object-cover" />}
        <div className="min-w-0 flex-1"><p className="font-display text-[52px] font-bold leading-[1.15]">{c.name_bn}</p><p className="text-[31px] leading-snug text-[#4c6056]">{c.name_en}</p><p className="mt-3 font-display text-[46px] font-extrabold leading-tight text-[#d90429]">{c.id}</p><p className="mt-2 text-[29px] leading-snug">{label('membershipType', c.type, t)}</p>{c.blood && <p className="text-[29px] leading-snug">{t('রক্তের গ্রুপ', 'Blood group')} <strong>{c.blood}</strong></p>}</div>
        <div className="text-center"><img src={c.qr} alt="" width={210} height={210} /><p className="text-[22px] text-[#4c6056]">{t('স্ক্যান করে যাচাই', 'Scan to verify')}</p></div>
      </div>
      <p className="bg-[#ffd166] py-2 text-center text-[25px] font-semibold leading-snug">{t('যোগদান', 'Joined')} {f.date(c.joined)}</p>
    </div>
  )
}
function Back({ c }: { c: CardData }) {
  const { t, f } = useI18n()
  return (
    <div style={{ width: W, height: H }} className="relative flex flex-col items-center justify-between overflow-hidden bg-[#06351a] px-14 py-10 text-center text-white">
      <img src="/images/logo.png" alt="" width={190} height={190} />
      <div><p className="font-display text-[56px] font-extrabold leading-tight text-[#ffd166]">ঐক্য - ক্রীড়া - শক্তি</p><p className="mt-3 text-[29px] leading-snug">{t('এলাকা', 'Area')} {f.pick(c, 'area')}, {t('মোবাইল', 'mobile')} {f.digits(c.mobile)}</p></div>
      <div className="w-full border-t border-white/25 pt-5 text-[27px] leading-snug"><p>{t('কার্ডটি পেলে ক্লাবের ঠিকানায় ফেরত দিন।', 'If found, please return this card to the club.')}</p><p className="text-white/80">{t('বালিকা বিদ্যালয় রোড, পূর্বধলা, নেত্রকোনা। স্থাপিত ২০০০।', 'Balika Bidyalaya Road, Purbadhala, Netrakona. Founded 2000.')}</p></div>
    </div>
  )
}

export function MemberCard({ card }: { card: CardData }) {
  const { t } = useI18n(); const front = useRef<HTMLDivElement>(null); const back = useRef<HTMLDivElement>(null); const [busy, setBusy] = useState<'png' | 'pdf' | null>(null)
  const shot = async (el: HTMLDivElement) => { const { toPng } = await import('html-to-image'); await document.fonts.ready; return toPng(el, { width: W, height: H, pixelRatio: 1.5, style: { transform: 'none' } }) }
  const save = async (kind: 'png' | 'pdf') => {
    setBusy(kind)
    try {
      const a = await shot(front.current!)
      if (kind === 'png') { const link = document.createElement('a'); link.href = a; link.download = `${card.id}.png`; link.click() }
      else { const [{ jsPDF }, b] = await Promise.all([import('jspdf'), shot(back.current!)]); const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [85.6, 54] }); pdf.addImage(a, 'PNG', 0, 0, 85.6, 54, undefined, 'FAST'); pdf.addPage([85.6, 54], 'landscape'); pdf.addImage(b, 'PNG', 0, 0, 85.6, 54, undefined, 'FAST'); pdf.save(`${card.id}.pdf`) }
    } catch { toast.error(t('কার্ড তৈরি করা যায়নি। আবার চেষ্টা করুন।', 'The card could not be created. Try again.')) }
    setBusy(null)
  }
  const side = (ref: typeof front, body: React.ReactNode, name: string) => <div role="img" aria-label={name} className="card-frame w-full max-w-[25.3rem] overflow-hidden rounded-xl border shadow-lg"><div ref={ref} className="card-scale">{body}</div></div>
  return (
    <div>
      <div className="flex flex-wrap gap-5">{side(front, <Front c={card} />, `${t('সদস্য কার্ড', 'Member card')} ${card.name_bn} ${card.id}`)}{side(back, <Back c={card} />, t('কার্ডের পেছনের দিক', 'Back of the card'))}</div>
      <div className="mt-5 flex flex-wrap gap-3"><Button loading={busy === 'pdf'} disabled={!!busy} onClick={() => save('pdf')}><FileDown aria-hidden />{t('PDF ডাউনলোড', 'Download PDF')}</Button><Button variant="outline" loading={busy === 'png'} disabled={!!busy} onClick={() => save('png')}><Download aria-hidden />{t('PNG ডাউনলোড', 'Download PNG')}</Button></div>
    </div>
  )
}
