'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { deleteRecord } from '@/actions/admin'
import { ConfirmButton } from '@/components/confirm-button'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Avatar, Badge, Empty, Panel, Table } from '@/components/ui/display'
import type { Choices } from '@/lib/admin-data'
import { TONE, label } from '@/lib/labels'
import { RESOURCES, type Column } from '@/lib/resources'
import type { Row } from '@/lib/utils'
import { RecordForm } from './record-form'

export function RecordManager({ resource, rows, choices, fixed, hrefBase, heading }: { resource: string; rows: Row[]; choices: Choices; fixed?: Row; hrefBase?: string; heading?: string }) {
  const { t, f } = useI18n(); const r = RESOURCES[resource]; const pk = r.pk ?? 'id'; const [edit, setEdit] = useState<Row | 'new' | null>(null); const one = t(...r.one)
  const cell = (c: Column, x: Row) => {
    const v = x[c.name]
    if (c.kind === 'pick') { const text = f.pick(x, c.name) || '—'; return hrefBase && c.strong ? <Link href={`${hrefBase}/${x[pk]}`} className="font-semibold text-brand hover:underline">{text}</Link> : <span className={c.strong ? 'font-semibold' : ''}>{text}</span> }
    if (c.kind === 'image') return <Avatar src={x._media?.[c.name]} name={f.pick(x) || f.pick(x, 'title') || String(x.name ?? '')} color={x.color} />
    if (c.kind === 'bool') return <Badge tone={v ? 'green' : 'neutral'}>{v ? t('হ্যাঁ', 'Yes') : t('না', 'No')}</Badge>
    if (c.kind === 'option') return <Badge tone={TONE[v]}>{label(c.options!, v, t)}</Badge>
    if (c.kind === 'relation') return choices[c.relation!]?.find((o) => o.value === v)?.label ?? '—'
    if (c.kind === 'date') return <span className="whitespace-nowrap">{f.date(v)}</span>
    if (c.kind === 'datetime') return <span className="whitespace-nowrap">{f.dateTime(v)}</span>
    if (c.kind === 'number') return <span className="tnum">{f.num(v)}</span>
    return <span className={c.strong ? 'font-semibold' : ''}>{typeof v === 'number' ? f.digits(v) : v || '—'}</span>
  }
  const add = <Button size={heading ? 'sm' : 'md'} onClick={() => setEdit('new')}><Plus aria-hidden />{t(`নতুন ${one}`, `Add ${one}`)}</Button>
  return (
    <>
      <Panel flush title={heading} action={heading ? add : undefined}>
        {!heading && <div className="flex justify-end border-b px-4 py-3">{add}</div>}
        {rows.length ? <Table caption={t(...r.title)} head={[...r.columns.map((c) => (c.kind === 'image' ? <span key={c.name} className="sr-only">{t(c.bn, c.en)}</span> : t(c.bn, c.en))), <span key="x" className="sr-only">{t('কাজ', 'Actions')}</span>]}>
          {rows.map((x) => <tr key={x[pk]}>{r.columns.map((c) => <td key={c.name} className={c.strong ? 'min-w-44' : ''}>{cell(c, x)}</td>)}<td><span className="flex justify-end gap-1.5"><Button variant="outline" size="icon" aria-label={t('সম্পাদনা', 'Edit')} onClick={() => setEdit(x)}><Pencil aria-hidden /></Button>{!r.noDelete && <ConfirmButton size="icon" aria-label={t('মুছুন', 'Delete')} title={t(`${one} মুছবেন?`, `Delete this ${one}?`)} body={`${f.pick(x) || f.pick(x, 'title') || x.name || x.event_name || ''}. ${t('এটি আর ফেরত আনা যাবে না।', 'This cannot be undone.')}`} confirm={t('মুছে ফেলুন', 'Delete')} success={t('মুছে ফেলা হয়েছে', 'Deleted')} action={() => deleteRecord(resource, String(x[pk]))}><Trash2 aria-hidden /></ConfirmButton>}</span></td></tr>)}
        </Table> : <Empty title={t('এখানে এখনো কিছু যোগ হয়নি', 'Nothing here yet')} action={add} />}
      </Panel>
      <Dialog wide open={!!edit} onOpenChange={(v) => !v && setEdit(null)} title={edit === 'new' ? t(`নতুন ${one}`, `Add ${one}`) : t(`${one} সম্পাদনা`, `Edit ${one}`)}>{edit && <RecordForm resource={resource} row={edit === 'new' ? null : edit} choices={choices} fixed={fixed} done={() => setEdit(null)} />}</Dialog>
    </>
  )
}
