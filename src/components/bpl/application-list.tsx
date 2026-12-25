'use client'
import { useState } from 'react'
import { Check as Tick, Pencil, X } from 'lucide-react'
import { ConfirmButton } from '@/components/confirm-button'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Avatar, Badge } from '@/components/ui/display'
import { Field, Textarea } from '@/components/ui/form'
import type { Choice } from '@/lib/admin-data'
import { nameOf } from '@/lib/bpl/text'
import { TONE, label } from '@/lib/labels'
import type { Row } from '@/lib/utils'
import { bplApi } from './client'
import { DeleteRecord } from './delete'
import { Choose, FormDialog, ReasonButton } from './forms'

export function ApplicationList({ rows, teams, editable }: { rows: Row[]; teams: Choice[]; editable: boolean }) {
  const { t, f } = useI18n(); const [picked, setPicked] = useState<string[]>([])
  const open = rows.filter((r) => r.status === 'pending').map((r) => r.id as string); const chosen = picked.filter((id) => open.includes(id))
  const quick = [t('খেলোয়াড় কোটা পূর্ণ', 'The player quota is full'), t('খেলার অভিজ্ঞতা যথেষ্ট নয়', 'Not enough playing experience'), t('ছবি স্পষ্ট নয়', 'The photo is unclear')]
  const approve = (ids: string[], names: string) => ({ title: t('আবেদন অনুমোদন করবেন?', 'Approve this application?'), body: t(`${names} খেলোয়াড় তালিকায় যুক্ত হবেন এবং বার্তা পাবেন।`, `${names} will join the player pool and be notified.`), confirm: t('অনুমোদন করুন', 'Approve'), danger: false, success: t('অনুমোদন হয়েছে, খেলোয়াড় তালিকায় যুক্ত', 'Approved and added to the players'), action: () => (ids.length === 1 ? bplApi('POST', `applications/${ids[0]}/approve`) : bplApi('POST', 'applications/bulk/approve', { ids })) })
  const reject = (ids: string[], names: string) => ({ title: t('আবেদন প্রত্যাখ্যান', 'Reject application'), body: t(`${names} কারণটি দেখতে পাবেন।`, `${names} will see the reason.`), confirm: t('প্রত্যাখ্যান করুন', 'Reject'), quick, success: t('প্রত্যাখ্যান করা হয়েছে', 'Rejected'), send: (reason: string) => (ids.length === 1 ? bplApi('POST', `applications/${ids[0]}/reject`, { reason }) : bplApi('POST', 'applications/bulk/reject', { ids, reason })) })
  const many = t(`${f.num(chosen.length)} জন`, `${chosen.length} players`)
  return (
    <>
      {editable && !!open.length && <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3 sm:px-5">
        <label className="flex min-h-9 items-center gap-3 font-medium"><input type="checkbox" className="size-5 accent-brand" checked={chosen.length === open.length} onChange={(e) => setPicked(e.target.checked ? open : [])} />{chosen.length ? t(`${f.num(chosen.length)}টি বাছাই`, `${chosen.length} selected`) : t('এই পাতার সব অপেক্ষমাণ', 'All pending on this page')}</label>
        {chosen.length > 1 && <><ConfirmButton {...approve(chosen, many)} variant="primary">{t('বাছাই করাগুলো অনুমোদন', 'Approve selected')}</ConfirmButton><ReasonButton {...reject(chosen, many)}>{t('বাছাই করাগুলো প্রত্যাখ্যান', 'Reject selected')}</ReasonButton></>}
      </div>}
      <ul className="divide-y">{rows.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 sm:px-5">
          {editable && a.status === 'pending' && <input type="checkbox" className="size-5 accent-brand" aria-label={t(`${f.pick(a)} বাছাই`, `Select ${f.pick(a)}`)} checked={chosen.includes(a.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id)))} />}
          <Avatar src={a.photo} name={f.pick(a)} className="size-12" />
          <div className="min-w-0 flex-1 basis-48"><p className="font-semibold">{f.pick(a)}</p><p className="text-[0.95rem] text-muted-foreground">{a.membership_id}, {f.pick(a, 'area')}, {label('bplRole', a.playing_role, t)}</p>{a.status === 'rejected' && <p className="text-[0.95rem] text-red">{t('কারণ', 'Reason')}: {a.rejection_reason}</p>}</div>
          <Badge tone={TONE[a.status]}>{label('bplApplication', a.status, t)}</Badge>
          <Dialog title={f.pick(a)} trigger={<Button size="sm" variant="outline">{t('বিস্তারিত', 'Details')}</Button>}>
            <div className="flex gap-4"><Avatar src={a.photo} name={f.pick(a)} className="h-32 w-28 text-4xl" /><div><p className="tnum text-xl font-bold">{a.membership_id}</p><p><a className="font-semibold text-brand hover:underline" href={`tel:${a.mobile}`}>{f.digits(a.mobile)}</a></p><p className="mt-2"><Badge tone="green">{t('এলাকা যাচাইকৃত', 'Area verified')}</Badge></p><p className="text-[0.95rem] text-muted-foreground">{f.pick(a, 'area')}{a.custom_locality && `, ${a.custom_locality}`}{a.verified_at && `, ${f.date(a.verified_at)}`}</p></div></div>
            <dl className="mt-5 divide-y border-y [&>div]:grid [&>div]:grid-cols-[9rem_1fr] [&>div]:gap-3 [&>div]:py-2 [&_dt]:text-muted-foreground">
              <div><dt>{t('ভূমিকা', 'Role')}</dt><dd>{label('bplRole', a.playing_role, t)}</dd></div><div><dt>{t('ব্যাটিং', 'Batting')}</dt><dd>{label('batting', a.batting_style, t)}</dd></div><div><dt>{t('বোলিং', 'Bowling')}</dt><dd>{label('bowling', a.bowling_style, t)}</dd></div>
              <div><dt>{t('জন্ম তারিখ', 'Date of birth')}</dt><dd>{f.date(a.dob)}</dd></div><div><dt>{t('পছন্দের দল', 'Preferred team')}</dt><dd>{nameOf(a, f, 'team_name') || t('বলেননি', 'Not stated')}</dd></div><div><dt>{t('অভিজ্ঞতা', 'Experience')}</dt><dd className="whitespace-pre-line">{a.experience || '—'}</dd></div><div><dt>{t('আবেদনের তারিখ', 'Applied on')}</dt><dd>{f.dateTime(a.created_at)}</dd></div>
              {a.reviewed_at && <div><dt>{t('সিদ্ধান্ত', 'Reviewed')}</dt><dd>{a.reviewer}, {f.dateTime(a.reviewed_at)}</dd></div>}
            </dl>
          </Dialog>
          {editable && <><FormDialog title={t('আবেদন সম্পাদনা', 'Edit application')} trigger={<Button size="sm" variant="outline" aria-label={t(`${f.pick(a)}: সম্পাদনা`, `Edit ${f.pick(a)}`)}><Pencil aria-hidden /></Button>} submit={t('সংরক্ষণ করুন', 'Save')} success={t('আবেদন হালনাগাদ হয়েছে', 'Application updated')} send={(v) => bplApi('PATCH', `applications/${a.id}`, v)}><PlayingFields value={a} teams={teams} /></FormDialog>
            {a.status !== 'approved' && <ConfirmButton {...approve([a.id], f.pick(a))} variant="primary"><Tick aria-hidden />{t('অনুমোদন', 'Approve')}</ConfirmButton>}{a.status === 'pending' && <ReasonButton {...reject([a.id], f.pick(a))}><X aria-hidden />{t('প্রত্যাখ্যান', 'Reject')}</ReasonButton>}
            <DeleteRecord path="applications" id={a.id as string} name={f.pick(a)} title={t(`${f.pick(a)}: আবেদন মুছবেন?`, `Delete the application of ${f.pick(a)}?`)} body={t('আবেদনটি ডাটাবেস থেকে পুরোপুরি মুছে যাবে। অনুমোদিত হয়ে থাকলে তাঁর খেলোয়াড়ের রেকর্ডও মুছে যাবে। কারণটি অডিট লগে থাকবে।', 'The application is removed from the database for good. If it was approved, the player record goes with it. The reason stays in the audit log.')} />
          </>}
        </li>))}</ul>
    </>
  )
}
/** The playing details, shared by the member's form and the admin's edit form. */
export function PlayingFields({ value, teams }: { value?: Row; teams: Choice[] }) {
  const { t } = useI18n()
  return (
    <>
      <Choose name="playing_role" label={t('ভূমিকা', 'Role')} from="bplRole" value={value?.playing_role ?? 'batsman'} /><Choose name="batting_style" label={t('ব্যাটিং', 'Batting')} from="batting" value={value?.batting_style ?? 'right'} />
      <Choose name="bowling_style" label={t('বোলিং', 'Bowling')} from="bowling" value={value?.bowling_style ?? 'none'} /><Choose name="preferred_team_id" label={t('পছন্দের দল', 'Preferred team')} options={teams} value={value?.preferred_team_id} empty={t('যেকোনো দল', 'Any team')} />
      <Field label={t('খেলার অভিজ্ঞতা', 'Playing experience')} hint={t('কোথায়, কত বছর খেলেছেন', 'Where and how long you have played')} className="sm:col-span-2">{(p) => <Textarea {...p} name="experience" rows={3} maxLength={600} defaultValue={value?.experience ?? ''} />}</Field>
    </>
  )
}
