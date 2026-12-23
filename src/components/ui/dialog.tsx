'use client'
import type { ReactNode } from 'react'
import { Dialog as D } from 'radix-ui'
import { X } from 'lucide-react'
import { useI18n } from '@/components/i18n-provider'
import { cn } from '@/lib/utils'

export function Dialog({ open, onOpenChange, title, description, children, wide, trigger, stadium }: {
  open?: boolean; onOpenChange?: (open: boolean) => void; title: string; description?: string; children: ReactNode; wide?: boolean; trigger?: ReactNode; stadium?: boolean
}) {
  const { t } = useI18n()
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <D.Trigger asChild>{trigger}</D.Trigger>}
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/55" />
        <D.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn('fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-lg border bg-card p-5 text-foreground shadow-2xl sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg sm:p-6', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg', stadium && 'stadium')}
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <D.Title className="font-display text-2xl font-bold">{title}</D.Title>
              {description && <D.Description className="mt-1 text-muted-foreground">{description}</D.Description>}
            </div>
            <D.Close className="-mr-2 -mt-1 grid size-10 shrink-0 place-items-center rounded-md hover:bg-muted" aria-label={t('বন্ধ করুন', 'Close')}><X className="size-5" /></D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}
