'use client'
import { Archive, ArchiveRestore, CirclePlay, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { ImageInput } from '@/components/admin/image-input'
import { ConfirmButton } from '@/components/confirm-button'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Field, Textarea } from '@/components/ui/form'
import { nameOf } from '@/lib/bpl/text'
import type { Row } from '@/lib/utils'
import { bplApi } from './client'
import { DeleteRecord } from './delete'
import { Check, FormDialog, Text } from './forms'

export function SeasonForm({ season: s, year }: { season?: Row; year: number }) {
  const { t } = useI18n(); const c = (s?.settings_json ?? {}) as Row; const [banner, setBanner] = useState<string>(s?.banner_url ?? '')
  const send = (v: Row) => { const { registration_open, registration_deadline, squad_max, team_budget, ...rest } = v; return bplApi(s ? 'PATCH' : 'POST', s ? `seasons/${s.id}` : 'seasons', { ...rest, banner_url: banner, settings_json: { registration_open, registration_deadline, squad_max, team_budget } }) }
  return (
    <FormDialog title={s ? t('সিজন সম্পাদনা', 'Edit season') : t('নতুন সিজন', 'New season')} submit={t('সংরক্ষণ করুন', 'Save')} success={s ? t('সিজন হালনাগাদ হয়েছে', 'Season updated') : t('সিজন তৈরি হয়েছে', 'Season created')} send={send}
      trigger={s ? <Button size="sm" variant="outline"><Pencil aria-hidden />{t('সম্পাদনা', 'Edit')}</Button> : <Button><Plus aria-hidden />{t('নতুন সিজন', 'New season')}</Button>}>
      <Text name="name" label={t('নাম (বাংলা)', 'Name (Bengali)')} value={s?.name} required minLength={2} maxLength={120} placeholder={t('যেমন BPL ২০২৭', 'e.g. BPL 2027')} /><Text name="name_en" label={t('নাম (ইংরেজি)', 'Name (English)')} value={s?.name_en} maxLength={120} />
      <Text name="year" label={t('বছর', 'Year')} type="number" min={2000} max={2100} value={s?.year ?? year} required /><Text name="registration_deadline" label={t('আবেদনের শেষ তারিখ', 'Application deadline')} type="date" value={c.registration_deadline} hint={t('খালি রাখলে নিজে বন্ধ না করা পর্যন্ত খোলা', 'Leave empty to keep it open until you close it')} />
      <Text name="squad_max" label={t('দলে সর্বোচ্চ খেলোয়াড়', 'Largest squad')} type="number" min={2} max={40} value={c.squad_max ?? 15} required /><Text name="team_budget" label={t('দলের বাজেট (টাকা)', 'Team budget (BDT)')} type="number" min={0} value={c.team_budget ?? 100000} required />
      <div className="sm:col-span-2"><Check name="registration_open" label={t('খেলোয়াড়দের আবেদন খোলা', 'Player applications are open')} hint={t('কেবল সক্রিয় সিজনে সদস্যরা আবেদন করতে পারেন।', 'Members can apply only to the active season.')} value={c.registration_open ?? true} /></div>
      <Field label={t('ব্যানার ছবি', 'Banner')} className="sm:col-span-2">{(p) => <ImageInput id={p.id} value={banner} onChange={setBanner} />}</Field>
      <Field label={t('নিয়মাবলি (বাংলা)', 'Rules (Bengali)')} hint={t('BPL পাতার নিয়মাবলি ট্যাবে দেখা যাবে', 'Shown on the Rules tab of the BPL page')} className="sm:col-span-2">{(p) => <Textarea {...p} name="rules_bn" rows={5} defaultValue={s?.rules_bn ?? ''} />}</Field><Field label={t('নিয়মাবলি (ইংরেজি)', 'Rules (English)')} className="sm:col-span-2">{(p) => <Textarea {...p} name="rules_en" rows={3} defaultValue={s?.rules_en ?? ''} />}</Field>
    </FormDialog>
  )
}
export function SeasonActions({ season: s, year }: { season: Row; year: number }) {
  const { t } = useI18n()
  if (s.archived_at) return <><ConfirmButton title={t('সিজন ফেরত আনবেন?', 'Restore this season?')} body={t('সিজনটি আবার সম্পাদনা করা যাবে।', 'The season becomes editable again.')} confirm={t('ফেরত আনুন', 'Restore')} danger={false} success={t('সিজন ফেরত এসেছে', 'Season restored')} action={() => bplApi('POST', `seasons/${s.id}/restore`)}><ArchiveRestore aria-hidden />{t('ফেরত আনুন', 'Restore')}</ConfirmButton><DeleteSeason season={s} /></>
  return (
    <>
      {!s.is_active && <ConfirmButton title={t('এই সিজন সক্রিয় করবেন?', 'Make this the active season?')} body={t('আগের সক্রিয় সিজন বন্ধ হবে। সদস্যরা নতুন সিজনে আবেদন করবেন।', 'The previous active season is switched off and members apply to this one.')} confirm={t('সক্রিয় করুন', 'Set active')} danger={false} success={t('সিজন সক্রিয় হয়েছে', 'Season is active')} action={() => bplApi('POST', `seasons/${s.id}/activate`)}><CirclePlay aria-hidden />{t('সক্রিয় করুন', 'Set active')}</ConfirmButton>}
      <SeasonForm season={s} year={year} />
      <ConfirmButton title={t('সিজন আর্কাইভ করবেন?', 'Archive this season?')} body={t('সব তথ্য থাকবে, কিন্তু ফেরত না আনা পর্যন্ত কিছু বদলানো যাবে না।', 'Everything is kept, but nothing can be changed until it is restored.')} confirm={t('আর্কাইভ করুন', 'Archive')} success={t('সিজন আর্কাইভ হয়েছে', 'Season archived')} action={() => bplApi('POST', `seasons/${s.id}/archive`)}><Archive aria-hidden />{t('আর্কাইভ', 'Archive')}</ConfirmButton>
      <DeleteSeason season={s} />
    </>
  )
}

/** Removes the season and everything in it: the players, the applications, the teams, the tournaments and the matches. */
export function DeleteSeason({ season: s }: { season: Row }) {
  const { t, f } = useI18n(); const name = nameOf(s, f)
  return <DeleteRecord path="seasons" id={s.id as string} name={name} title={t(`${name} মুছবেন?`, `Delete ${name}?`)} body={t(`${name} সিজনের সব খেলোয়াড়, আবেদন, দল, টুর্নামেন্ট ও ম্যাচ ডাটাবেস থেকে পুরোপুরি মুছে যাবে। কারণটি অডিট লগে থাকবে।`, `${name}, with every player, application, team, tournament and match in it, is removed from the database for good. The reason stays in the audit log.`)} quick={[t('ভুল করে সিজন তৈরি হয়েছিল', 'The season was made by mistake'), t('পরীক্ষামূলক সিজন ছিল', 'It was a test season')]} />
}
