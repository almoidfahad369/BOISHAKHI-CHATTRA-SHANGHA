import { Button } from '@/components/ui/button'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { Input, Select } from '@/components/ui/form'
import { Pager } from '@/components/ui/pager'
import { getAudit, openBpl, rows } from '@/lib/bpl/data'
import { versus } from '@/lib/bpl/text'
import { OPTIONS, label, type Option, type Tone } from '@/lib/labels'

const SIZE = 40
const tone = (a: string): Tone => (/undo|deleted|removed|rejected|revoked|_lock$|ended/.test(a) ? 'red' : /override|corrected|revised|changed/.test(a) ? 'gold' : 'green')
const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v))
export default async function Audit({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { t, f, client } = await openBpl('/admin/bpl/audit'); const q = await searchParams; const page = Math.max(1, Number(q.page) || 1)
  const [list, seen] = await Promise.all([getAudit({ action: q.action, who: q.who, match: q.match, from: q.from, to: q.to, page, size: SIZE }), client.from('bpl_score_audit').select('changed_by').not('changed_by', 'is', null).order('id', { ascending: false }).limit(1000)])
  const ids = [...new Set(rows(seen).map((x) => x.changed_by as string))]; const users = ids.length ? rows(await client.from('users').select('id, full_name').in('id', ids).order('full_name')) : []
  const base = `/admin/bpl/audit?${new URLSearchParams(Object.entries({ action: q.action, who: q.who, match: q.match, from: q.from, to: q.to }).filter((x): x is [string, string] => !!x[1]))}`
  return (
    <>
      <PageHead title={t('BPL অডিট', 'BPL audit')}>{t('সংশোধন, লক, হাতে বদল, অনুমোদন ও দায়িত্বের পূর্ণ তালিকা। কেউ মুছতে বা বদলাতে পারে না।', 'Every correction, lock, manual change, approval and assignment. Nobody can edit or delete it.')}</PageHead>
      <form className="mb-4 flex flex-wrap items-end gap-2"><Select name="action" defaultValue={q.action ?? ''} aria-label={t('কাজ', 'Action')} className="w-52"><option value="">{t('সব কাজ', 'All actions')}</option>{(OPTIONS.bplAction as Option[]).map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select><Select name="who" defaultValue={q.who ?? ''} aria-label={t('কে করেছেন', 'Who')} className="w-48"><option value="">{t('সবাই', 'Everyone')}</option>{users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</Select><Input type="date" name="from" defaultValue={q.from} aria-label={t('এই তারিখ থেকে', 'From date')} className="w-40" /><Input type="date" name="to" defaultValue={q.to} aria-label={t('এই তারিখ পর্যন্ত', 'To date')} className="w-40" />{q.match && <input type="hidden" name="match" value={q.match} />}<Button type="submit" variant="outline">{t('দেখুন', 'Show')}</Button></form>
      <Panel flush>{list.rows.length ? <ul className="divide-y">{list.rows.map((x) => { const a = x.old_value ?? {}; const b = x.new_value ?? {}; const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => k !== 'updated_at' && JSON.stringify(a[k]) !== JSON.stringify(b[k])); return (
        <li key={x.id}><details><summary className="grid cursor-pointer list-none gap-1 px-4 py-3 hover:bg-muted sm:px-5 [&::-webkit-details-marker]:hidden"><span className="flex flex-wrap items-center gap-x-3 gap-y-1"><Badge tone={tone(x.action)}>{label('bplAction', x.action, t)}</Badge><span className="font-semibold">{x.match ? versus(x.match, f, t) : (b.user ?? a.user ?? b.player ?? a.player ?? b.name ?? a.name)}</span><span className="text-[0.95rem] text-muted-foreground sm:ml-auto">{x.by ?? t('সিস্টেম', 'System')}, {f.dateTime(x.created_at)}</span></span>{x.reason && <span>{t('কারণ', 'Reason')}: {x.reason}</span>}</summary>
          <dl className="bg-muted px-5 py-3">{keys.length ? keys.map((k) => <div key={k} className="grid gap-1 border-t py-1.5 first:border-0 md:grid-cols-[12rem_1fr_1fr]"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 break-words text-[#b00321]">{show(a[k])}</dd><dd className="min-w-0 break-words text-[#0a5a26]">{show(b[k])}</dd></div>) : <p className="text-muted-foreground">{t('আর কোনো বিবরণ নেই।', 'No further details.')}</p>}</dl></details></li>) })}</ul> : <Empty title={t('কোনো রেকর্ড মেলেনি', 'No records match')} />}</Panel>
      <Pager page={page} size={SIZE} total={list.total} base={base} />
    </>
  )
}
