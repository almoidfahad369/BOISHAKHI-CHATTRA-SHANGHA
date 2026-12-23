'use client'
import { useId, useState } from 'react'
import { Check, X } from 'lucide-react'
import { useI18n } from '@/components/i18n-provider'
import type { Choice } from '@/lib/admin-data'
import { cn } from '@/lib/utils'
import { Input } from './form'

/** A searchable picker for long lists such as members. */
export function Combobox({ id, options, value, onChange, required, invalid }: { id?: string; options: Choice[]; value: string; onChange: (value: string) => void; required?: boolean; invalid?: boolean }) {
  const { t } = useI18n(); const list = useId(); const [open, setOpen] = useState(false); const [text, setText] = useState(''); const [at, setAt] = useState(0)
  const chosen = options.find((o) => o.value === value); const q = text.trim().toLowerCase()
  const hits = options.filter((o) => !q || o.label.toLowerCase().includes(q) || o.note?.toLowerCase().includes(q)).slice(0, 50)
  const pick = (v: string) => { onChange(v); setOpen(false); setText('') }
  return (
    <div className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <Input id={id} role="combobox" aria-expanded={open} aria-controls={list} aria-autocomplete="list" aria-activedescendant={open && hits[at] ? `${list}-${at}` : undefined} aria-invalid={invalid || undefined} autoComplete="off" required={required && !value} className="pr-10"
        placeholder={t('নাম লিখে খুঁজুন', 'Type a name to search')} value={open ? text : chosen?.label ?? ''} onFocus={() => { setOpen(true); setAt(0) }} onChange={(e) => { setText(e.target.value); setAt(0); setOpen(true) }}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(i + 1, hits.length - 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(i - 1, 0)) } else if (e.key === 'Enter' && open && hits[at]) { e.preventDefault(); pick(hits[at].value) } else if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) } }} />
      {value && !open && <button type="button" className="absolute right-1 top-1 grid size-9 place-items-center rounded-md hover:bg-muted" aria-label={t('মুছুন', 'Clear')} onClick={() => onChange('')}><X className="size-4" /></button>}
      {open && <ul id={list} role="listbox" className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-md border bg-card py-1 shadow-xl">{hits.map((o, i) => <li key={o.value} id={`${list}-${i}`} role="option" aria-selected={o.value === value} onPointerDown={(e) => { e.preventDefault(); pick(o.value) }} className={cn('flex cursor-pointer items-center justify-between gap-3 px-3 py-2', i === at && 'bg-muted')}><span className="min-w-0 truncate">{o.label}</span><span className="flex shrink-0 items-center gap-2 text-[0.9rem] text-muted-foreground">{o.note}{o.value === value && <Check className="size-4 text-brand" />}</span></li>)}{!hits.length && <li className="px-3 py-2 text-muted-foreground">{t('মিল পাওয়া যায়নি', 'No match')}</li>}</ul>}
    </div>
  )
}
