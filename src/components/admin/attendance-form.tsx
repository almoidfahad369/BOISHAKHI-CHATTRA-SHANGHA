'use client'
import { useState } from 'react'
import { markAttendance } from '@/actions/admin'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Empty, Panel } from '@/components/ui/display'
import { Input } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import type { Choice } from '@/lib/admin-data'
import { OPTIONS } from '@/lib/labels'
import { cn } from '@/lib/utils'

const ON: Record<string, string> = { present: 'bg-brand text-white', late: 'bg-gold text-[#10231a]', absent: 'bg-[#d90429] text-white', excused: 'bg-[#4c6056] text-white' }

export function AttendanceForm({ event, people, saved, going }: { event: string; people: Choice[]; saved: Record<string, string>; going: string[] }) {
  const { t, f } = useI18n(); const { run, pending } = useAction(); const [marks, setMarks] = useState(saved); const [q, setQ] = useState('')
  const list = people.filter((p) => !q || `${p.label} ${p.note}`.toLowerCase().includes(q.toLowerCase()))
  const present = Object.values(marks).filter((s) => ['present', 'late'].includes(s)).length
  const changed = Object.fromEntries(Object.entries(marks).filter(([k, v]) => saved[k] !== v))
  if (!people.length) return <Panel><Empty title={t('এই সভার জন্য কোনো সদস্য নেই', 'No members for this meeting')}>{t('কমিটিতে সদস্য যোগ করলে তালিকা দেখা যাবে।', 'Add members to the committee to see them here.')}</Empty></Panel>
  return (
    <Panel flush>
      <div className="flex flex-wrap items-center gap-2 border-b p-4"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('সদস্য খুঁজুন', 'Find a member')} aria-label={t('সদস্য খুঁজুন', 'Find a member')} className="min-w-40 flex-1 sm:max-w-xs" /><Button variant="outline" onClick={() => setMarks((m) => ({ ...Object.fromEntries(people.map((p) => [p.value, 'absent'])), ...m }))}>{t('বাকিদের অনুপস্থিত', 'Mark the rest absent')}</Button></div>
      <ul className="divide-y">{list.map((p) => (
        <li key={p.value} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <span><span className="font-semibold">{p.label}</span><span className="tnum block text-[0.95rem] text-muted-foreground">{p.note}{going.includes(p.value) && `, ${t('আসবেন বলেছেন', 'said yes')}`}</span></span>
          <span role="group" aria-label={p.label} className="flex overflow-hidden rounded-md border">{OPTIONS.attendance.map(([v, bn, en]) => <button key={v} type="button" aria-pressed={marks[p.value] === v} onClick={() => setMarks((m) => ({ ...m, [p.value]: v }))} className={cn('min-h-10 border-l px-2.5 font-medium first:border-l-0 sm:px-3.5', marks[p.value] === v ? ON[v] : 'hover:bg-muted')}>{t(bn, en)}</button>)}</span>
        </li>))}</ul>
      <div className="sticky bottom-0 flex items-center justify-between gap-3 border-t bg-card p-4"><p className="tnum text-lg font-semibold">{t(`${f.num(present)} জন উপস্থিত`, `${present} present`)}</p><Button loading={pending} disabled={!Object.keys(changed).length} onClick={() => run(() => markAttendance(event, changed), { success: t('উপস্থিতি সংরক্ষিত হয়েছে', 'Attendance saved') })}>{t('সংরক্ষণ করুন', 'Save')}</Button></div>
    </Panel>
  )
}
