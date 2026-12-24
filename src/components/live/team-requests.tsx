'use client'
import { Check, X } from 'lucide-react'
import { proposeTeamChange, reviewTeamChange } from '@/actions/teams'
import { Choose, FormDialog, ReasonButton, Text } from '@/components/bpl/forms'
import { ConfirmButton } from '@/components/confirm-button'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Field, Textarea } from '@/components/ui/form'
import type { Choice } from '@/lib/admin-data'

export function ProposeChange({ scope, team, name, short, color, captain, squad }: { scope: 'bpl' | 'tournament'; team: string; name: string; short: string; color: string; captain: string | null; squad: Choice[] }) {
  const { t } = useI18n()
  return (
    <FormDialog title={t(`${name}: পরিবর্তনের প্রস্তাব`, `${name}: propose a change`)} description={t('টুর্নামেন্ট অ্যাডমিন অনুমোদন দিলে দলের তথ্য বদলাবে।', 'The team changes once a tournament admin approves.')} submit={t('প্রস্তাব পাঠান', 'Send proposal')} success={t('প্রস্তাব পাঠানো হয়েছে', 'Proposal sent')} trigger={<Button>{t('পরিবর্তন প্রস্তাব করুন', 'Propose a change')}</Button>}
      send={(v) => proposeTeamChange({ scope, team, note: v.note, captain_player_id: v.captain_player_id === captain ? '' : v.captain_player_id, short_name: v.short_name === short ? '' : v.short_name, color: v.color.toLowerCase() === color.toLowerCase() ? '' : v.color })}>
      <Choose name="captain_player_id" label={t('অধিনায়ক', 'Captain')} options={squad} value={captain} empty={t('বাছাই করুন', 'Choose')} className="sm:col-span-2" />
      <Text name="short_name" label={t('সংক্ষিপ্ত নাম', 'Short name')} value={short} maxLength={5} /><Text name="color" label={t('দলের রঙ', 'Team colour')} type="color" value={color} />
      <Field label={t('অন্য অনুরোধ বা কারণ', 'Another request, or the reason')} hint={t('যেমন কোনো খেলোয়াড় বদলানোর অনুরোধ', 'For example a request to replace a player')} className="sm:col-span-2">{(p) => <Textarea {...p} name="note" rows={3} maxLength={500} />}</Field>
    </FormDialog>
  )
}
export function ReviewChange({ id }: { id: string }) {
  const { t } = useI18n()
  return (
    <div className="flex flex-wrap gap-2">
      <ConfirmButton variant="primary" danger={false} title={t('প্রস্তাব অনুমোদন করবেন?', 'Approve this proposal?')} body={t('দলের তথ্য সঙ্গে সঙ্গে বদলাবে। শুধু লেখা অনুরোধ হলে কাজটি আপনাকে নিজে করতে হবে।', 'The team changes at once. A written request still has to be carried out by you.')} confirm={t('অনুমোদন দিন', 'Approve')} success={t('অনুমোদন দেওয়া হয়েছে', 'Approved')} action={() => reviewTeamChange(id, true)}><Check aria-hidden />{t('অনুমোদন দিন', 'Approve')}</ConfirmButton>
      <ReasonButton title={t('প্রস্তাব ফেরত দিন', 'Turn down the proposal')} body={t('টিম অ্যাডমিন কারণটি দেখতে পাবেন।', 'The Team Admin sees the reason.')} confirm={t('ফেরত দিন', 'Turn down')} success={t('প্রস্তাব ফেরত দেওয়া হয়েছে', 'Proposal turned down')} send={(reason) => reviewTeamChange(id, false, reason)}><X aria-hidden />{t('ফেরত দিন', 'Turn down')}</ReasonButton>
    </div>
  )
}
