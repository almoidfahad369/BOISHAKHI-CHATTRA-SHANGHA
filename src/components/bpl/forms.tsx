'use client'
import { useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import type { Choice } from '@/lib/admin-data'
import { OPTIONS, type Option, type OptionKey } from '@/lib/labels'
import type { ActionResult, Row } from '@/lib/utils'
import { readForm } from './client'

type Send = (values: Row) => Promise<ActionResult<unknown>>
/** A dialog with one form. It closes and refreshes the page once the server has accepted the values. */
export function FormDialog({ title, description, trigger, submit, success, send, children, wide, stadium, danger, disabled }: { title: string; description?: string; trigger: ReactNode; submit: string; success: string; send: Send; children: ReactNode; wide?: boolean; stadium?: boolean; danger?: boolean; disabled?: boolean }) {
  const { run, pending } = useAction(); const [open, setOpen] = useState(false)
  const go = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); e.stopPropagation(); const values = readForm(e.currentTarget); run(() => send(values), { success, onSuccess: () => setOpen(false) }) }
  return (
    <Dialog open={open} onOpenChange={setOpen} title={title} description={description} trigger={trigger} wide={wide} stadium={stadium}>
      <form onSubmit={go} className="grid gap-4 sm:grid-cols-2">{children}<div className="sm:col-span-2"><Button type="submit" variant={danger ? 'danger' : 'primary'} loading={pending} disabled={disabled} className="w-full sm:w-auto">{submit}</Button></div></form>
    </Dialog>
  )
}

/** Asks for the reason that is written to the audit trail before a correction or a destructive step. */
export function ReasonButton({ title, body, label, confirm, success, send, quick = [], children, stadium, danger = true, onDone, ...button }: Omit<ComponentProps<typeof Button>, 'title'> & { title: string; body?: string; label?: string; confirm: string; success: string; send: (reason: string) => Promise<ActionResult<unknown>>; quick?: string[]; danger?: boolean; stadium?: boolean; onDone?: () => void }) {
  const { t } = useI18n(); const { run, pending } = useAction(); const [open, setOpen] = useState(false); const [reason, setReason] = useState('')
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setReason('') }} title={title} description={body} stadium={stadium} trigger={<Button variant="outline" size="sm" {...button}>{children}</Button>}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); run(() => send(reason), { success, onSuccess: () => { setOpen(false); setReason(''); onDone?.() } }) }}>
        {!!quick.length && <div className="flex flex-wrap gap-2">{quick.map((q) => <Button key={q} size="sm" variant="outline" onClick={() => setReason(q)}>{q}</Button>)}</div>}
        <Field label={label ?? t('কারণ', 'Reason')} required hint={t('কমপক্ষে ৫ অক্ষর। অডিটে থাকবে।', 'At least 5 characters. Kept in the audit trail.')}>{(p) => <Textarea {...p} rows={3} required minLength={5} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setOpen(false)}>{t('ফিরে যান', 'Go back')}</Button><Button type="submit" variant={danger ? 'danger' : 'primary'} loading={pending} disabled={reason.trim().length < 5}>{confirm}</Button></div>
      </form>
    </Dialog>
  )
}

export function Choose({ name, label, options, from, value, required, empty, hint, className, onChange }: { name: string; label: string; options?: Choice[]; from?: OptionKey; value?: string | null; required?: boolean; empty?: string; hint?: string; className?: string; onChange?: (v: string) => void }) {
  const { t } = useI18n(); const list: Choice[] = options ?? (OPTIONS[from!] as Option[]).map(([v, bn, en]) => ({ value: v, label: t(bn, en) }))
  return <Field label={label} required={required} hint={hint} className={className}>{(p) => <Select {...p} name={name} defaultValue={value ?? ''} required={required} onChange={(e) => onChange?.(e.target.value)}>{(empty !== undefined || (required && !from)) && <option value="">{empty || t('বাছাই করুন', 'Choose')}</option>}{list.map((o) => <option key={o.value} value={o.value}>{o.label}{o.note ? ` (${o.note})` : ''}</option>)}</Select>}</Field>
}
/** Searchable picker for long lists, readable by readForm through a hidden input. */
export function Search({ name, label, options, value, required, hint, className }: { name: string; label: string; options: Choice[]; value?: string | null; required?: boolean; hint?: string; className?: string }) {
  const [v, setV] = useState(value ?? '')
  return <Field label={label} required={required} hint={hint} className={className}>{(p) => <><Combobox id={p.id} options={options} value={v} onChange={setV} required={required} /><input type="hidden" name={name} value={v} /></>}</Field>
}
export function Text({ name, label, value, hint, className, ...input }: Omit<ComponentProps<'input'>, 'value'> & { name: string; label: string; value?: string | number | null; hint?: string }) {
  return <Field label={label} required={input.required} hint={hint} className={className}>{(p) => <Input {...p} {...input} name={name} defaultValue={value ?? ''} />}</Field>
}
export function Check({ name, label, hint, value }: { name: string; label: string; hint?: string; value?: boolean }) {
  return <label className="flex cursor-pointer items-start gap-3 rounded-md border p-3 has-checked:border-primary has-checked:bg-muted"><input type="checkbox" name={name} defaultChecked={value} className="mt-1 size-5 shrink-0 accent-brand" /><span><span className="block font-semibold">{label}</span>{hint && <span className="block text-[0.95rem] text-muted-foreground">{hint}</span>}</span></label>
}
