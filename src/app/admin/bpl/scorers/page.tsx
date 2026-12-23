import { AddScorer, ScorerActions } from '@/components/bpl/admin-tools'
import { Badge, Empty, PageHead, Panel } from '@/components/ui/display'
import { loadChoices } from '@/lib/admin-data'
import { getMatches, getScorers, openBpl, rows } from '@/lib/bpl/data'
import { isDone, versus } from '@/lib/bpl/text'

export default async function Scorers() {
  const { t, f, client, season } = await openBpl('/admin/bpl/scorers')
  const [scorers, choices, matches] = await Promise.all([getScorers(), loadChoices(['users'], f, t), season ? getMatches(season.id) : []])
  const assigned = [...new Set(scorers.flatMap((s) => [...s.primary, ...s.read_only]))]; const all = assigned.length ? rows(await client.from('bpl_match_list').select('*').in('id', assigned)) : []
  const open = matches.filter((m) => !isDone(m) && !m.is_locked).map((m) => ({ value: m.id as string, label: `${versus(m, f, t)}, ${m.match_datetime ? f.dateTime(m.match_datetime) : t('সময় ঠিক হয়নি', 'time not set')}` }))
  return (
    <>
      <PageHead title={t('স্কোরার', 'Scorers')} action={<AddScorer users={(choices.users ?? []).filter((u) => !scorers.some((s) => s.id === u.value))} />}>{t('স্কোরার কেবল দায়িত্ব পাওয়া ম্যাচের স্কোরিং পাতা দেখতে পান।', 'A scorer can open only the scoring page of assigned matches.')}</PageHead>
      <Panel flush>{scorers.length ? <ul className="divide-y">{scorers.map((s) => { const mine = all.filter((m) => !isDone(m) && (s.primary.includes(m.id) || s.read_only.includes(m.id))); return (
        <li key={s.id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-5"><div className="min-w-0"><p className="font-semibold">{s.full_name || '—'}</p><p className="text-[0.95rem] text-muted-foreground">{s.email ?? s.mobile}</p>{mine.length ? <ul className="mt-2 grid gap-1">{mine.map((m) => <li key={m.id} className="flex flex-wrap items-center gap-2"><Badge tone={s.primary.includes(m.id) ? 'green' : 'neutral'}>{s.primary.includes(m.id) ? t('প্রধান', 'Primary') : t('শুধু দেখা', 'View only')}</Badge>{versus(m, f, t)}</li>)}</ul> : <p className="mt-1">{t('সামনে কোনো ম্যাচের দায়িত্ব নেই।', 'No upcoming assignments.')}</p>}</div><ScorerActions id={s.id} name={s.full_name} matches={open} /></li>) })}</ul> : <Empty title={t('এখনো কোনো স্কোরার নেই', 'No scorers yet')}>{t('একজন সদস্যকে স্কোরার করুন, তারপর ম্যাচের দায়িত্ব দিন।', 'Promote a member, then assign matches.')}</Empty>}</Panel>
    </>
  )
}
