'use client'
import { useState, type ComponentProps, type ReactNode } from 'react'
import { AlertDialog as A } from 'radix-ui'
import type { ActionResult } from '@/lib/utils'
import { useI18n } from './i18n-provider'
import { Button } from './ui/button'
import { useAction } from './use-action'

export function ConfirmButton({ title, body, confirm, action, success, children, danger = true, ...button }: Omit<ComponentProps<typeof Button>, 'action'> & {
  title: string; body: string; confirm: string; action: () => Promise<ActionResult<any>>; success?: string; children: ReactNode; danger?: boolean
}) {
  const { t } = useI18n()
  const { run, pending } = useAction()
  const [open, setOpen] = useState(false)
  return (
    <A.Root open={open} onOpenChange={setOpen}>
      <A.Trigger asChild><Button variant="outline" size="sm" {...button}>{children}</Button></A.Trigger>
      <A.Portal>
        <A.Overlay className="fixed inset-0 z-50 bg-black/55" />
        <A.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-card p-6 text-foreground shadow-2xl">
          <A.Title className="font-display text-2xl font-bold">{title}</A.Title>
          <A.Description className="mt-2 text-muted-foreground">{body}</A.Description>
          <div className="mt-6 flex justify-end gap-2">
            <A.Cancel asChild><Button variant="outline">{t('ফিরে যান', 'Go back')}</Button></A.Cancel>
            <Button variant={danger ? 'danger' : 'primary'} loading={pending} onClick={() => run(action, { success, onSuccess: () => setOpen(false), onError: () => setOpen(false) })}>{confirm}</Button>
          </div>
        </A.Content>
      </A.Portal>
    </A.Root>
  )
}
