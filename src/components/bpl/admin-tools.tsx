'use client'
import { Pencil, Trash2, UserPlus, UserRoundPlus } from 'lucide-react'
import { ConfirmButton } from '@/components/confirm-button'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import type { Choice } from '@/lib/admin-data'
import { nameOf } from '@/lib/bpl/text'
import type { Row } from '@/lib/utils'
import { bplApi } from './client'
import { DeleteRecord } from './delete'
import { Check, Choose, FormDialog, ReasonButton, Search, Text } from './forms'

export function PointsTools({ row }: { row: Row }) {
  const { t, f } = useI18n(); const name = nameOf(row, f); const number = (key: string, text: string, min = 0, max = 200, step = '1') => <Text name={key} label={text} type="number" min={min} max={max} step={step} value={Number(row[key])} required />
  return (
    <span className="flex justify-end gap-2">
      <FormDialog title={t('পয়েন্ট নিজে বদলান', 'Change points by hand')} description={t(`${name}: হাতে বদল বাতিল না করা পর্যন্ত এই সারি আর নিজে থেকে বদলাবে না।`, `${name}: this row stops updating by itself until the manual change is removed.`)} submit={t('সংরক্ষণ করুন', 'Save')} success={t('পয়েন্ট বদলানো হয়েছে', 'Points changed')} danger send={(v) => bplApi('PATCH', `points-table/${row.id}`, v)} trigger={<Button size="sm" variant="outline" aria-label={t(`${name}: পয়েন্ট বদলান`, `Change points of ${name}`)}><Pencil aria-hidden /></Button>}>
        {number('played', t('ম্যাচ', 'Played'))}{number('won', t('জয়', 'Won'))}{number('lost', t('হার', 'Lost'))}{number('tie', t('টাই/ফলহীন', 'Tied/no result'))}{number('points', t('পয়েন্ট', 'Points'), -50, 1000)}{number('nrr', t('নেট রান রেট', 'Net run rate'), -99, 99, '0.001')}<Text name="reason" label={t('কারণ', 'Reason')} required minLength={5} maxLength={300} className="sm:col-span-2" hint={t('কমপক্ষে ৫ অক্ষর। অডিটে থাকবে।', 'At least 5 characters. Kept in the audit trail.')} />
      </FormDialog>
      {row.is_manual_override && <ReasonButton danger={false} title={t('হাতে বদল বাতিল করবেন?', 'Remove the manual change?')} body={t(`${name}: ম্যাচের ফল থেকে আবার হিসাব হবে।`, `${name}: the row is worked out from the results again.`)} confirm={t('বাতিল করুন', 'Remove')} quick={[t('ভুল করে বদলানো হয়েছিল', 'It was changed by mistake')]} success={t('আবার হিসাব হয়েছে', 'Recalculated')} send={(reason) => bplApi('DELETE', `points-table/${row.id}`, { reason })}><Trash2 aria-hidden />{t('হাতে বদল বাতিল', 'Remove change')}</ReasonButton>}
    </span>
  )
}
export function Recalculate({ season }: { season: string }) {
  const { t } = useI18n()
  return <ConfirmButton size="md" danger={false} title={t('আবার হিসাব করবেন?', 'Recalculate?')} body={t('সব ম্যাচের ফল থেকে পয়েন্ট, রান রেট ও পরিসংখ্যান নতুন করে হিসাব হবে। হাতে বদলানো সারি একই থাকবে।', 'Points, run rate and statistics are worked out from every result again. Rows changed by hand stay as they are.')} confirm={t('হিসাব করুন', 'Recalculate')} success={t('হিসাব শেষ', 'Recalculated')} action={() => bplApi('POST', `points-table/recalculate?season=${season}`)}>{t('আবার হিসাব করুন', 'Recalculate')}</ConfirmButton>
}

export function SettingsForm({ settings: s, season }: { settings: Row; season: string }) {
  const { t } = useI18n()
  return (
    <FormDialog wide title={t('নিয়ম বদলান', 'Change the rules')} description={t('পয়েন্ট বদলালে পয়েন্ট টেবিল সঙ্গে সঙ্গে আবার হিসাব হয়।', 'Changing points recalculates the table at once.')} submit={t('সংরক্ষণ করুন', 'Save')} success={t('সেটিংস সংরক্ষণ হয়েছে', 'Settings saved')} send={(v) => bplApi('PATCH', `settings?season=${season}`, v)} trigger={<Button><Pencil aria-hidden />{t('নিয়ম বদলান', 'Change the rules')}</Button>}>
      <Text name="points_win" label={t('জয়ে পয়েন্ট', 'Points for a win')} type="number" min={0} max={20} value={s.points_win} required /><Text name="points_tie" label={t('টাই বা ফলহীন ম্যাচে', 'Tie or no result')} type="number" min={0} max={20} value={s.points_tie} required /><Text name="points_loss" label={t('হারে', 'Loss')} type="number" min={0} max={20} value={s.points_loss} required />
      <Text name="overs_per_match" label={t('প্রতি ইনিংসে ওভার', 'Overs per innings')} type="number" min={1} max={50} value={s.overs_per_match} required hint={t('নতুন টুর্নামেন্টে এই মান বসবে', 'Used for new tournaments')} /><Text name="players_per_side" label={t('একাদশে খেলোয়াড়', 'Players per side')} type="number" min={2} max={11} value={s.players_per_side} required hint={t('এর এক কম উইকেট পড়লে ইনিংস শেষ', 'The innings ends at one wicket fewer')} />
      <Text name="undo_window_minutes" label={t('কত মিনিটের মধ্যে বল বাতিল করা যাবে', 'Minutes in which a ball can be undone')} type="number" min={0} max={1440} value={s.undo_window_minutes} required hint={t('০ দিলে সীমা নেই। BPL অ্যাডমিনের জন্য সীমা খাটে না।', '0 means no limit. BPL Admins are not limited.')} />
      <div className="grid gap-2 sm:col-span-2"><Check name="auto_end_innings" label={t('ইনিংস নিজে থেকে শেষ হবে', 'End the innings automatically')} hint={t('সব ওভার, সব উইকেট বা লক্ষ্য শেষ হলে। বন্ধ রাখলে স্কোরার নিজে শেষ করবেন।', 'When the overs, wickets or target are done. If off, the scorer ends it.')} value={s.auto_end_innings} /><Check name="nrr_enabled" label={t('নেট রান রেট', 'Net run rate')} hint={t('পয়েন্ট সমান হলে ক্রম ঠিক করে', 'Separates teams level on points')} value={s.nrr_enabled} /><Check name="auto_strike_rotation" label={t('স্ট্রাইক নিজে থেকে বদলাবে', 'Rotate the strike automatically')} hint={t('বিজোড় রানে ও ওভার শেষে', 'On odd runs and at the end of an over')} value={s.auto_strike_rotation} /><Check name="dls_enabled" label={t('সংশোধিত লক্ষ্য (DLS)', 'Revised target (DLS)')} hint={t('বৃষ্টি হলে আম্পায়ারের DLS শিট দেখে অ্যাডমিন নতুন লক্ষ্য ও ওভার দেবেন', 'After rain an admin enters the new target and overs from the umpires’ DLS sheet')} value={s.dls_enabled} /></div>
    </FormDialog>
  )
}

export function AddScorer({ users }: { users: Choice[] }) {
  const { t } = useI18n()
  return (
    <div className="flex flex-wrap gap-2">
      <FormDialog title={t('সদস্যকে স্কোরার করুন', 'Make a member a scorer')} description={t('তিনি নিজের আগের লগইন দিয়েই স্কোরিং করবেন।', 'They keep using the login they already have.')} submit={t('স্কোরার করুন', 'Make scorer')} success={t('স্কোরার যুক্ত হয়েছেন', 'Scorer added')} send={(v) => bplApi('POST', 'scorers', { user_id: v.user_id })} trigger={<Button><UserRoundPlus aria-hidden />{t('সদস্যকে স্কোরার করুন', 'Promote a member')}</Button>}><Search name="user_id" label={t('নাম বা মোবাইল', 'Name or mobile')} options={users} required className="sm:col-span-2" /></FormDialog>
      <FormDialog title={t('নতুন স্কোরার অ্যাকাউন্ট', 'New scorer account')} description={t('ক্লাবের সদস্য নন এমন স্কোরারের জন্য। ইমেইল ও পাসওয়ার্ড তাঁকে জানিয়ে দিন।', 'For a scorer who is not a member. Pass the email and password on to them.')} submit={t('অ্যাকাউন্ট তৈরি করুন', 'Create account')} success={t('স্কোরার অ্যাকাউন্ট তৈরি হয়েছে', 'Scorer account created')} send={(v) => bplApi('POST', 'scorers', v)} trigger={<Button variant="outline"><UserPlus aria-hidden />{t('নতুন অ্যাকাউন্ট', 'New account')}</Button>}><Text name="name" label={t('নাম', 'Name')} required minLength={2} maxLength={80} className="sm:col-span-2" /><Text name="email" label={t('ইমেইল', 'Email')} type="email" required /><Text name="password" label={t('প্রাথমিক পাসওয়ার্ড', 'First password')} required minLength={10} maxLength={72} autoComplete="off" hint={t('কমপক্ষে ১০ অক্ষর', 'At least 10 characters')} /></FormDialog>
    </div>
  )
}
export function ScorerActions({ id, name, matches }: { id: string; name: string; matches: Choice[] }) {
  const { t } = useI18n()
  return (
    <div className="flex flex-wrap gap-2">
      <FormDialog title={t(`${name}: ম্যাচের দায়িত্ব`, `${name}: assign a match`)} submit={t('সংরক্ষণ করুন', 'Save')} success={t('দায়িত্ব হালনাগাদ হয়েছে', 'Assignment updated')} disabled={!matches.length} send={(v) => bplApi('POST', `matches/${v.match}/scorer`, { user_id: id, level: v.level })} trigger={<Button size="sm">{t('ম্যাচ দিন', 'Assign match')}</Button>}>{matches.length ? <><Choose name="match" label={t('ম্যাচ', 'Match')} options={matches} required className="sm:col-span-2" /><Choose name="level" label={t('অনুমতি', 'Permission')} options={[{ value: 'primary', label: t('প্রধান স্কোরার', 'Primary scorer') }, { value: 'read_only', label: t('শুধু দেখা', 'View only') }, { value: 'none', label: t('দায়িত্ব থেকে সরান', 'Remove from match') }]} value="primary" className="sm:col-span-2" /></> : <p className="sm:col-span-2">{t('এই সিজনে শেষ না হওয়া কোনো ম্যাচ নেই।', 'There are no unfinished matches this season.')}</p>}</FormDialog>
      <DeleteRecord path="scorers" id={id} name={name} title={t(`${name} স্কোরারের রেকর্ড মুছবেন?`, `Delete the scorer record of ${name}?`)} body={t(`${name} স্কোরারের তালিকা থেকে মুছে যাবেন এবং সঙ্গে সঙ্গে সব ম্যাচের স্কোরিং থেকে বাদ যাবেন। কারণটি অডিট লগে থাকবে।`, `${name} leaves the scorer register and loses access to scoring at once. The reason stays in the audit log.`)} quick={[t('দায়িত্ব শেষ হয়েছে', 'The duty is over')]} label={t(`${name} মুছুন`, `Delete ${name}`)} />
    </div>
  )
}
