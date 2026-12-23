'use client'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { acceptPlayer, deleteMatch, generateFixtures, saveMatch, setBestPlayer, setChampions } from '@/actions/sports'
import { ConfirmButton } from '@/components/confirm-button'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Badge, Empty, Panel, Table } from '@/components/ui/display'
import { Field, Input, Select } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import type { Choices } from '@/lib/admin-data'
import { toLocalInput } from '@/lib/i18n'
import { OPTIONS, TONE, label } from '@/lib/labels'
import { resultText, teamName } from '@/lib/match'
import type { Row } from '@/lib/utils'

const read = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string> }

export function PendingPlayers({ players }: { players: Row[] }) {
  const { t, f } = useI18n(); const { run, pending } = useAction()
  return (
    <Panel title={t('নতুন নিবন্ধন, ক্যাটাগরি দিন', 'New registrations: set a category')} className="mb-5">
      <ul className="divide-y">{players.map((p) => (
        <li key={p.id} className="py-3 first:pt-0 last:pb-0">
          <form className="flex flex-wrap items-end justify-between gap-3" onSubmit={(e) => { const v = read(e); run(() => acceptPlayer(p.id, v.category, Number(v.price)), { success: t('নিলামের জন্য প্রস্তুত', 'Ready for the auction') }) }}>
            <div className="min-w-48 flex-1"><p className="font-semibold">{f.pick(p)}</p><p className="text-[0.95rem] text-muted-foreground">{[label('playerRole', p.role, t), p.batting_style, p.bowling_style, p.career_note].filter(Boolean).join(', ')}</p></div>
            <Select name="category" defaultValue="C" aria-label={t('ক্যাটাগরি', 'Category')} className="w-32">{OPTIONS.playerCategory.map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select>
            <Input name="price" type="number" min={0} step={100} defaultValue={1000} required aria-label={t('ভিত্তিমূল্য', 'Base price')} className="w-28" /><Button type="submit" disabled={pending}>{t('গ্রহণ', 'Accept')}</Button>
          </form>
        </li>))}</ul>
    </Panel>
  )
}

export function FixtureGenerator({ id, teams, knockout, start }: { id: string; teams: number; knockout: boolean; start: string }) {
  const { t, f } = useI18n(); const { run, pending } = useAction()
  return (
    <Panel title={t('সূচি নিজে থেকে তৈরি করুন', 'Generate fixtures')} className="mb-5">
      <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5" onSubmit={(e) => { const v = read(e); run(() => generateFixtures(id, { mode: v.mode as 'league', date: v.date, time: v.time, perDay: Number(v.perDay), gap: Number(v.gap), shuffle: v.shuffle === 'on' }), { onSuccess: (n) => toast.success(t(`${f.num(n ?? 0)}টি ম্যাচ তৈরি হয়েছে`, `${n ?? 0} matches created`)) }) }}>
        <Field label={t('ধরন', 'Type')}>{(p) => <Select {...p} name="mode" defaultValue={knockout ? 'knockout' : 'league'}><option value="league">{t('লিগ, সবাই সবার সাথে', 'League, everyone once')}</option><option value="double">{t('লিগ, দুইবার করে', 'League, home and away')}</option><option value="knockout">{t('নকআউট ড্র', 'Knockout draw')}</option></Select>}</Field>
        <Field label={t('শুরুর তারিখ', 'First day')}>{(p) => <Input {...p} name="date" type="date" defaultValue={start} required />}</Field>
        <Field label={t('প্রথম ম্যাচ', 'First match')}>{(p) => <Input {...p} name="time" type="time" defaultValue="15:00" required />}</Field>
        <Field label={t('দিনে কয়টি', 'Matches a day')}>{(p) => <Input {...p} name="perDay" type="number" min={1} max={20} defaultValue={2} required />}</Field>
        <Field label={t('বিরতি (মিনিট)', 'Minutes apart')}>{(p) => <Input {...p} name="gap" type="number" min={10} max={600} defaultValue={180} required />}</Field>
        <label className="flex items-center gap-3 sm:col-span-2 lg:col-span-3"><input type="checkbox" name="shuffle" defaultChecked className="size-5 accent-brand" />{t('লটারি করে সাজান (সিড থাকলে টিক তুলে দিন)', 'Draw at random (untick to use seeds)')}</label>
        <Button type="submit" loading={pending} disabled={teams < 2} className="lg:col-span-2">{teams < 2 ? t('আগে ২টি দল যোগ করুন', 'Add 2 teams first') : t(`${f.num(teams)} দলের সূচি তৈরি`, `Create for ${teams} teams`)}</Button>
      </form>
    </Panel>
  )
}

export function MatchManager({ tournament, matches, choices, engine }: { tournament: string; matches: Row[]; choices: Choices; engine: string }) {
  const { t, f } = useI18n(); const { run, pending } = useAction(); const [edit, setEdit] = useState<Row | null>(null); const teams = choices.teams ?? []
  const versus = (m: Row) => `${teamName(m, 'a', f, t)} ${t('বনাম', 'v')} ${teamName(m, 'b', f, t)}`
  return (
    <>
      <Panel flush title={t('ম্যাচ', 'Matches')} action={<Button size="sm" onClick={() => setEdit({ match_no: matches.length + 1, stage: 'group' })}><Plus aria-hidden />{t('ম্যাচ যোগ করুন', 'Add match')}</Button>}>
        {matches.length ? <Table caption={t('ম্যাচ', 'Matches')} head={['#', t('ম্যাচ', 'Match'), t('পর্ব', 'Stage'), t('সময়', 'Time'), t('অবস্থা', 'Status'), '']}>{matches.map((m) => (
          <tr key={m.id}><td className="tnum">{f.num(m.match_no)}</td><td className="min-w-56 font-semibold">{versus(m)}{m.status === 'completed' && <span className="block text-[0.95rem] font-normal text-muted-foreground">{resultText(m, f, t)}</span>}</td><td className="whitespace-nowrap">{label('matchStage', m.stage, t)}</td><td className="whitespace-nowrap">{f.dateTime(m.scheduled_at)}</td><td><Badge tone={TONE[m.status]}>{label('matchStatus', m.status, t)}</Badge></td>
            <td><span className="flex justify-end gap-1.5">{m.status === 'scheduled' && <><Button size="icon" variant="outline" aria-label={t('সম্পাদনা', 'Edit')} onClick={() => setEdit(m)}><Pencil aria-hidden /></Button><ConfirmButton size="icon" aria-label={t('মুছুন', 'Delete')} title={t('ম্যাচ মুছবেন?', 'Delete this match?')} body={versus(m)} confirm={t('মুছে ফেলুন', 'Delete')} action={() => deleteMatch(m.id)}><Trash2 aria-hidden /></ConfirmButton></>}<Button asChild size="sm" variant="outline"><Link href={`/admin/scoring/${m.id}`}>{t('স্কোরিং', 'Score')}</Link></Button></span></td></tr>))}</Table>
          : <Empty title={t('এখনো কোনো ম্যাচ নেই', 'No matches yet')} />}
      </Panel>
      <Dialog open={!!edit} onOpenChange={(v) => !v && setEdit(null)} title={edit?.id ? t('ম্যাচ সম্পাদনা', 'Edit match') : t('নতুন ম্যাচ', 'New match')}>{edit && (
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { const v = read(e); run(() => saveMatch(tournament, edit.id ?? null, v), { success: t('সংরক্ষণ হয়েছে', 'Saved'), onSuccess: () => setEdit(null) }) }}>
          {(['a', 'b'] as const).map((s) => <Field key={s} label={s === 'a' ? t('প্রথম দল', 'First team') : t('দ্বিতীয় দল', 'Second team')}>{(p) => <Select {...p} name={`team_${s}_id`} defaultValue={edit[`team_${s}_id`] ?? ''}><option value="">{t('পরে ঠিক হবে', 'To be decided')}</option>{teams.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>}</Field>)}
          <Field label={t('পর্ব', 'Stage')}>{(p) => <Select {...p} name="stage" defaultValue={edit.stage}>{OPTIONS.matchStage.map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select>}</Field>
          <Field label={t('ম্যাচ নম্বর', 'Match number')}>{(p) => <Input {...p} name="match_no" type="number" min={1} defaultValue={edit.match_no} required />}</Field>
          <Field label={t('তারিখ ও সময়', 'Date and time')}>{(p) => <Input {...p} name="scheduled_at" type="datetime-local" defaultValue={toLocalInput(edit.scheduled_at)} />}</Field>
          <Field label={t('ভেন্যু', 'Venue')}>{(p) => <Select {...p} name="venue_id" defaultValue={edit.venue_id ?? ''}><option value="">{t('ঠিক হয়নি', 'Not set')}</option>{choices.venues?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>}</Field>
          {engine === 'cricket' && <Field label={t('ওভার (আলাদা হলে)', 'Overs (if different)')}>{(p) => <Input {...p} name="overs" type="number" min={1} max={50} defaultValue={edit.overs ?? ''} />}</Field>}
          <Field label={t('আম্পায়ার / রেফারি', 'Umpires / referee')}>{(p) => <Input {...p} name="officials" defaultValue={edit.officials ?? ''} />}</Field>
          <Button type="submit" loading={pending} className="sm:col-span-2">{t('সংরক্ষণ করুন', 'Save')}</Button>
        </form>)}</Dialog>
    </>
  )
}

export function HonoursForm({ id, choices, value }: { id: string; choices: Choices; value: Record<string, string | null> }) {
  const { t } = useI18n(); const { run, pending } = useAction()
  const pick = (name: string, list: 'teams' | 'players', text: string) => <Field label={text}>{(p) => <Select {...p} name={name} defaultValue={value[name] ?? ''}><option value="">{t('বাছাই করুন', 'Choose')}</option>{choices[list]?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>}</Field>
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Panel title={t('চ্যাম্পিয়ন ও রানার্সআপ', 'Champions and runners-up')}><p className="mb-4 text-muted-foreground">{t('ফাইনাল ম্যাচের ফল দিলে এটি নিজে থেকে বসে। ফাইনাল ছাড়া লিগের জন্য এখানে নিশ্চিত করুন; টুর্নামেন্ট সমাপ্ত হবে।', 'The result of the final fills this in. For a league without a final, confirm it here; that closes the tournament.')}</p><form className="grid gap-4" onSubmit={(e) => { const v = read(e); run(() => setChampions(id, v.champion, v.runner), { success: t('সংরক্ষণ হয়েছে', 'Saved') }) }}>{pick('champion', 'teams', t('চ্যাম্পিয়ন', 'Champions'))}{pick('runner', 'teams', t('রানার্সআপ', 'Runners-up'))}<Button type="submit" loading={pending} className="justify-self-start">{t('নিশ্চিত করুন', 'Confirm')}</Button></form></Panel>
      <Panel title={t('টুর্নামেন্ট সেরা খেলোয়াড়', 'Player of the tournament')}><form className="grid gap-4" onSubmit={(e) => { const v = read(e); run(() => setBestPlayer(id, v.best), { success: t('সংরক্ষণ হয়েছে', 'Saved') }) }}>{pick('best', 'players', t('খেলোয়াড়', 'Player'))}<Button type="submit" loading={pending} className="justify-self-start">{t('সংরক্ষণ করুন', 'Save')}</Button></form></Panel>
    </div>
  )
}
