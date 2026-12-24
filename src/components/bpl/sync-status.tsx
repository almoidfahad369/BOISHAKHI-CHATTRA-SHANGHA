'use client'
import { Check as Tick, CloudOff, Loader2, Lock, TriangleAlert } from 'lucide-react'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import type { EMPTY } from '@/lib/bpl/outbox'
import { cn } from '@/lib/utils'

/** Whether everything the scorer entered has reached the server. */
export function SyncStatus({ queue, waiting, retry, discard }: { queue: typeof EMPTY; waiting: number; retry: () => void; discard: () => void }) {
  const { t, f } = useI18n(); const row = 'flex items-center gap-2 rounded-md [&_svg]:shrink-0 px-3 py-2 text-[0.98rem]'
  if (queue.refused) return <div role="alert" className="grid gap-3 rounded-lg border-2 border-[#d90429] p-4"><p className="flex gap-2 font-semibold"><TriangleAlert className="mt-1 size-5 shrink-0" aria-hidden />{t(`${f.num(waiting)}টি এন্ট্রি সার্ভার নেয়নি: ${queue.refused}`, `${waiting} entries were not accepted: ${queue.refused}`)}</p><div className="flex flex-wrap gap-2"><Button size="sm" onClick={retry}>{t('আবার পাঠান', 'Send again')}</Button><Button size="sm" variant="danger" onClick={discard}>{t(`${f.num(waiting)}টি বাদ দিন`, `Discard ${waiting}`)}</Button></div></div>
  if (queue.offline) return <p role="status" className={cn(row, 'bg-gold font-semibold text-[#10231a]')}><CloudOff className="size-5" aria-hidden />{t(`ইন্টারনেট নেই। স্কোর দিয়ে যান, ${f.num(waiting)}টি এই ফোনে জমা আছে।`, `No connection. Keep scoring, ${waiting} entries are kept on this phone.`)}</p>
  return <p role="status" className={cn(row, 'px-0 text-muted-foreground')}>{waiting ? <><Loader2 className="size-4 animate-spin" aria-hidden />{t(`${f.num(waiting)}টি পাঠানো হচ্ছে`, `Sending ${waiting}`)}</> : <><Tick className="size-4" aria-hidden />{t('সব স্কোর সংরক্ষিত', 'Every entry is saved')}</>}</p>
}

export function LockedNote({ manager }: { manager: boolean }) {
  const { t } = useI18n()
  return <p className="flex items-start gap-3 rounded-lg bg-[#d90429] p-4 font-semibold text-white" role="status"><Lock className="mt-1 size-5 shrink-0" aria-hidden />{manager ? t('ম্যাচটি লক করা। স্কোর বদলাতে আগে আনলক করুন।', 'This match is locked. Unlock it to change the score.') : t('ম্যাচটি লক করা। অ্যাডমিন আনলক করলে স্কোর দেওয়া যাবে।', 'This match is locked. Scoring opens again once an admin unlocks it.')}</p>
}
