'use client'
import { Lock, LockOpen, UserCheck } from 'lucide-react'
import { bplApi } from '@/components/bpl/client'
import { Choose, FormDialog, ReasonButton } from '@/components/bpl/forms'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import type { Choice } from '@/lib/admin-data'

export function LockMatch({ id, locked }: { id: string; locked: boolean }) {
  const { t } = useI18n()
  return <ReasonButton danger={!locked} title={locked ? t('ম্যাচ আনলক করবেন?', 'Unlock the match?') : t('ম্যাচ লক করবেন?', 'Lock the match?')} body={locked ? t('স্কোরার আবার স্কোর দিতে পারবেন।', 'The scorer can enter scores again.') : t('আনলক না করা পর্যন্ত কেউ স্কোর বদলাতে পারবেন না।', 'Nobody can change the score until it is unlocked.')} confirm={locked ? t('আনলক করুন', 'Unlock') : t('লক করুন', 'Lock')} success={locked ? t('ম্যাচ আনলক হয়েছে', 'Match unlocked') : t('ম্যাচ লক হয়েছে', 'Match locked')} send={(reason) => bplApi('POST', `/api/admin/matches/${id}/${locked ? 'unlock' : 'lock'}`, { reason })}>{locked ? <LockOpen aria-hidden /> : <Lock aria-hidden />}{locked ? t('আনলক', 'Unlock') : t('লক', 'Lock')}</ReasonButton>
}
export function AssignScorer({ id, scorers, now }: { id: string; scorers: Choice[]; now?: { user: string; level: string } | null }) {
  const { t } = useI18n(); const name = scorers.find((s) => s.value === now?.user)?.label
  return (
    <FormDialog title={t('ম্যাচ স্কোরার', 'Match scorer')} description={t('একজন প্রধান স্কোরারই স্কোর দিতে পারেন। নতুন কাউকে দিলে আগের জনের দায়িত্ব শেষ হবে।', 'Only one primary scorer can enter the score. Choosing someone new ends the previous one’s duty.')} submit={t('সংরক্ষণ করুন', 'Save')} success={t('স্কোরার ঠিক হয়েছে', 'Scorer saved')} send={(v) => bplApi('POST', `/api/admin/matches/${id}/scorer`, v)} trigger={<Button size="sm" variant="outline"><UserCheck aria-hidden />{name ?? t('স্কোরার দিন', 'Assign scorer')}</Button>}>
      {scorers.length ? <><Choose name="user_id" label={t('স্কোরার', 'Scorer')} options={scorers} value={now?.user} required /><Choose name="level" label={t('দায়িত্ব', 'Duty')} value={now?.level ?? 'primary'} options={[{ value: 'primary', label: t('প্রধান স্কোরার', 'Primary scorer') }, { value: 'read_only', label: t('শুধু দেখা', 'View only') }, { value: 'none', label: t('দায়িত্ব নেই', 'No duty') }]} /></> : <p className="text-muted-foreground sm:col-span-2">{t('এখনো কোনো ম্যাচ স্কোরার নেই। “অ্যাডমিন ও রোল” পাতায় কাউকে Match Scorer রোল দিন।', 'There are no match scorers yet. Give someone the Match Scorer role under “Admins and roles”.')}</p>}
    </FormDialog>
  )
}
