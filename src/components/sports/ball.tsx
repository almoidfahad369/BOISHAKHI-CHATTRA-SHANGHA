import { cn, type Row } from '@/lib/utils'
import type { Format } from '@/lib/i18n'

export function Ball({ ball: b, f, className }: { ball: Row; f: Format; className?: string }) {
  const extra = { wide: 'Wd', noball: 'Nb', bye: 'B', legbye: 'Lb' }[b.extra_type as string]
  const runs = b.runs_bat + b.runs_extra - (extra === 'Wd' || extra === 'Nb' ? 1 : 0)
  const text = b.wicket_type ? 'W' : extra ? `${extra}${runs ? f.num(runs) : ''}` : f.num(b.runs_bat)
  return <span className={cn('tnum grid h-9 min-w-9 place-items-center rounded-full border px-1.5 text-[0.95rem] font-bold', b.wicket_type ? 'border-transparent bg-[#d90429] text-white' : b.runs_bat === 6 ? 'border-transparent bg-gold text-[#10231a]' : b.runs_bat === 4 ? 'border-transparent bg-[#4fd07d] text-[#04170d]' : 'bg-muted', className)}>{text}</span>
}
