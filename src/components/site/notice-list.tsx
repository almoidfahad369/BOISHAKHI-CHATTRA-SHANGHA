import { Paperclip, Pin } from 'lucide-react'
import { Badge } from '@/components/ui/display'
import { mediaUrl } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'
import { label } from '@/lib/labels'
import type { Row } from '@/lib/utils'

/** Notices open in place, so a reader on a slow phone needs no second page load. */
export async function NoticeList({ notices, openFirst }: { notices: Row[]; openFirst?: boolean }) {
  const { t, f } = await getI18n()
  return (
    <ul className="divide-y">
      {notices.map((n, i) => (
        <li key={n.id}>
          <details className="group" open={openFirst && i === 0}>
            <summary className="flex list-none gap-4 py-3.5 [&::-webkit-details-marker]:hidden">
              <span className="grid w-14 shrink-0 content-center rounded-md bg-muted py-1.5 text-center leading-none"><span className="tnum text-2xl font-bold">{f.day(n.published_at)}</span><span className="mt-1 text-sm text-muted-foreground">{f.month(n.published_at)}</span></span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-lg font-semibold leading-snug group-hover:text-brand">{n.is_pinned && <Pin className="mr-1.5 inline size-4 -translate-y-px fill-gold text-[#8a6100]" aria-label={t('পিন করা', 'Pinned')} />}{f.pick(n, 'title')}</span>
                <span className="mt-1 flex flex-wrap gap-2"><Badge tone={n.category === 'urgent' ? 'red' : 'neutral'}>{label('noticeCategory', n.category, t)}</Badge>{n.audience === 'members' && <Badge tone="green">{t('সদস্যদের জন্য', 'Members')}</Badge>}</span>
              </span>
            </summary>
            <div className="pb-4 pl-[4.5rem]">
              <p className="max-w-[65ch] whitespace-pre-line">{f.pick(n, 'body') || t('বিস্তারিত ক্লাব কার্যালয়ে জানা যাবে।', 'Ask at the club office for details.')}</p>
              {n.attachment_url && <a href={mediaUrl(n.attachment_url)!} className="mt-2 inline-flex items-center gap-1.5 font-semibold text-brand underline underline-offset-4"><Paperclip className="size-4" aria-hidden />{t('সংযুক্তি দেখুন', 'View attachment')}</a>}
            </div>
          </details>
        </li>
      ))}
    </ul>
  )
}
