'use client'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { saveRecord } from '@/actions/admin'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import type { Choices } from '@/lib/admin-data'
import { todayInDhaka, toLocalInput } from '@/lib/i18n'
import { OPTIONS } from '@/lib/labels'
import { RESOURCES, activeFields, type Field as F } from '@/lib/resources'
import { resourceSchema } from '@/lib/schemas'
import type { Row } from '@/lib/utils'
import { ImageInput } from './image-input'

const start = (f: F, row: Row | null) => {
  const v = row?.[f.name]
  if (f.type === 'datetime') return v ? toLocalInput(v) : f.required && !row ? toLocalInput(new Date().toISOString()) : ''
  if (row) return f.type === 'bool' ? !!v : v ?? ''
  return f.default ?? (f.type === 'bool' ? false : f.type === 'date' && f.required ? todayInDhaka() : '')
}

export function RecordForm({ resource, row, choices, fixed, done }: { resource: string; row: Row | null; choices: Choices; fixed?: Row; done: () => void }) {
  const { t } = useI18n(); const { run, pending } = useAction(); const r = RESOURCES[resource]; const pk = r.pk ?? 'id'
  const { register, handleSubmit, control, setValue, formState: { errors } } = useForm<Row>({
    defaultValues: Object.fromEntries(r.fields.map((f) => [f.name, start(f, row)])),
    resolver: (values, context, options) => (zodResolver(resourceSchema(activeFields(r.fields, values), t)) as any)(values, context, options),
  })
  const values = useWatch({ control }) as Row
  const save = handleSubmit((_, e) => { e?.preventDefault(); run(() => saveRecord(resource, row ? String(row[pk]) : null, values, fixed), { success: t('সংরক্ষণ হয়েছে', 'Saved'), onSuccess: done }) })
  return (
    <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
      {activeFields(r.fields, values).map((f) => f.type === 'bool'
        ? <label key={f.name} className={`flex min-h-11 items-center gap-3 self-end ${f.half ? '' : 'sm:col-span-2'}`}><input type="checkbox" {...register(f.name)} className="size-5 accent-brand" /><span className="font-medium">{t(f.bn, f.en)}</span></label>
        : <Field key={`${f.name}${f.type}`} label={t(f.bn, f.en)} hint={f.hint && t(...f.hint)} required={f.required} error={errors[f.name]?.message as string | undefined} className={f.half ? '' : 'sm:col-span-2'}>{(p) => {
          if (f.type === 'textarea') return <Textarea {...p} {...register(f.name)} rows={3} />
          if (f.type === 'image') return <ImageInput id={p.id} value={values[f.name] ?? ''} onChange={(v) => setValue(f.name, v, { shouldValidate: true })} />
          if (f.type === 'select') return <Select {...p} {...register(f.name)}>{(OPTIONS[f.options!] as [string, string, string][]).map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select>
          if (f.type === 'relation') return ['members', 'users', 'players'].includes(f.relation!) ? <Combobox id={p.id} options={choices[f.relation!] ?? []} value={values[f.name] ?? ''} onChange={(v) => setValue(f.name, v, { shouldValidate: true })} invalid={!!errors[f.name]} /> : <Select {...p} {...register(f.name)}><option value="">{t('বাছাই করুন', 'Choose')}</option>{(choices[f.relation!] ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
          return <Input {...p} {...register(f.name)} type={{ number: 'text', date: 'date', datetime: 'datetime-local', color: 'color', url: 'url' }[f.type as string] ?? 'text'} inputMode={f.type === 'number' ? 'numeric' : undefined} readOnly={f.name === pk && !!row} className={f.type === 'color' ? 'h-11 p-1' : ''} />
        }}</Field>)}
      <div className="sticky bottom-0 -mx-1 flex justify-end gap-2 bg-card px-1 pb-1 pt-3 sm:col-span-2"><Button variant="outline" onClick={done}>{t('বাতিল', 'Cancel')}</Button><Button type="submit" loading={pending}>{t('সংরক্ষণ করুন', 'Save')}</Button></div>
    </form>
  )
}
