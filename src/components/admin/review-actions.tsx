'use client'
import { useState } from 'react'
import { Check, MapPinCheck, X } from 'lucide-react'
import { approveMember, rejectMember, reviewChange, verifyArea } from '@/actions/membership'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Field, Input, Textarea } from '@/components/ui/form'
import { useAction } from '@/components/use-action'
import type { Row } from '@/lib/utils'

export function ReviewActions({ member: m, review, approve }: { member: Row; review: boolean; approve: boolean }) {
  const { t } = useI18n(); const { run, pending } = useAction(); const [note, setNote] = useState(''); const [rejecting, setRejecting] = useState(false); const [reason, setReason] = useState('')
  const quick = [t('ঠিকানার প্রমাণ মেলেনি', 'The address could not be confirmed'), t('ছবি স্পষ্ট নয়, নতুন ছবি দিন', 'The photo is unclear, please send a new one'), t('ক্লাবের এলাকার বাইরে', "Outside the club's area")]
  return (
    <div className="mt-5 border-t pt-5">
      {rejecting ? <div className="grid gap-3"><Field label={t('প্রত্যাখ্যানের কারণ (আবেদনকারী দেখতে পাবেন)', 'Reason for rejection (the applicant will see it)')} required>{(p) => <Textarea {...p} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} autoFocus />}</Field><div className="flex flex-wrap gap-2">{quick.map((x) => <Button key={x} size="sm" variant="outline" onClick={() => setReason(x)}>{x}</Button>)}</div><div className="flex gap-2"><Button variant="danger" loading={pending} disabled={reason.trim().length < 5} onClick={() => run(() => rejectMember(m.id, reason), { success: t('প্রত্যাখ্যান করা হয়েছে, আবেদনকারীকে জানানো হচ্ছে', 'Rejected. The applicant is being told.') })}>{t('প্রত্যাখ্যান নিশ্চিত করুন', 'Confirm rejection')}</Button><Button variant="outline" onClick={() => setRejecting(false)}>{t('ফিরে যান', 'Go back')}</Button></div></div>
        : <><div className="grid gap-4">{m.status === 'pending' && review && <Field label={t('যাচাইয়ের বিবরণ', 'Verification note')} required={m.strict} hint={t('যেমন কে, কীভাবে ঠিকানা যাচাই করেছেন', 'For example who checked the address and how')}>{(p) => <Input {...p} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>}
          <div className="flex flex-wrap gap-2">{m.status === 'pending' && review && <Button loading={pending} disabled={m.strict && note.trim().length < 5} onClick={() => run(() => verifyArea(m.id, note), { success: t('এলাকা যাচাই হয়েছে, এখন চূড়ান্ত অনুমোদন বাকি', 'Area verified. Final approval is next.') })}><MapPinCheck aria-hidden />{t('এলাকা যাচাই করুন', 'Verify area')}</Button>}
            {m.status === 'area_verified' && approve && <Button loading={pending} onClick={() => run(() => approveMember(m.id), { success: t(`${m.name} এখন সদস্য। কার্ড তৈরি হয়েছে।`, `${m.name} is now a member. The card is ready.`) })}><Check aria-hidden />{t('অনুমোদন দিন', 'Approve')}</Button>}
            <Button variant="outline" disabled={pending} onClick={() => setRejecting(true)}><X aria-hidden />{t('প্রত্যাখ্যান', 'Reject')}</Button></div></div></>}
    </div>
  )
}
export function ChangeActions({ id }: { id: string }) {
  const { t } = useI18n(); const { run, pending } = useAction(); const [note, setNote] = useState('')
  return <div className="grid gap-3"><Field label={t('মন্তব্য (ঐচ্ছিক)', 'Note (optional)')}>{(p) => <Input {...p} value={note} onChange={(e) => setNote(e.target.value)} />}</Field><div className="flex gap-2"><Button loading={pending} onClick={() => run(() => reviewChange(id, true, note), { success: t('তথ্য হালনাগাদ হয়েছে', 'Details updated') })}>{t('অনুমোদন দিন', 'Approve')}</Button><Button variant="outline" disabled={pending} onClick={() => run(() => reviewChange(id, false, note), { success: t('অনুরোধ বাতিল হয়েছে', 'Request declined') })}>{t('বাতিল করুন', 'Decline')}</Button></div></div>
}
