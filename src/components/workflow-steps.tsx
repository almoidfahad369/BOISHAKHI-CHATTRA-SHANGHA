'use client'
import { Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useI18n } from './i18n-provider'

export function WorkflowSteps({ status, reason, membershipId }: { status: string; reason?: string | null; membershipId?: string | null }) {
  const { t } = useI18n(); const at = { pending: 1, area_verified: 2, approved: 3, rejected: 1 }[status] ?? 0
  const steps = [t('আবেদন জমা হয়েছে', 'Application received'), t('এলাকা ও ঠিকানা যাচাই', 'Area and address check'), t('কমিটির অনুমোদন', 'Committee approval')]
  return (
    <div>
      <ol className="grid gap-3">{steps.map((s, i) => { const done = i < at; const current = i === at && status !== 'rejected'; return <li key={s} className="flex items-center gap-3" aria-current={current ? 'step' : undefined}><span className={cn('grid size-8 shrink-0 place-items-center rounded-full border-2 font-bold', done ? 'border-brand bg-brand text-white' : current ? 'border-gold bg-gold text-[#10231a]' : 'text-muted-foreground')}>{done ? <Check className="size-4" aria-hidden /> : null}</span><span className={cn(done || current ? 'font-semibold' : 'text-muted-foreground')}>{s}{current && <span className="font-normal text-muted-foreground"> ({t('চলছে', 'in progress')})</span>}</span></li> })}</ol>
      {status === 'approved' && membershipId && <p className="mt-4 rounded-md bg-[#0b6e2e]/10 px-4 py-3 font-semibold text-[#0a5a26]">{t('সদস্য নম্বর', 'Membership ID')} {membershipId}</p>}
      {status === 'rejected' && <p className="mt-4 flex gap-2 rounded-md bg-[#d90429]/10 px-4 py-3 text-[#b00321]"><X className="mt-1 size-5 shrink-0" aria-hidden /><span><strong className="block">{t('আবেদন অনুমোদিত হয়নি', 'Application not approved')}</strong>{reason}</span></p>}
    </div>
  )
}
