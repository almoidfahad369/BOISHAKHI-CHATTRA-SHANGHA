'use client'
import { useCallback, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import type { ActionResult } from '@/lib/utils'
import { useI18n } from './i18n-provider'

/** Runs a server action with a pending state, a toast and fresh data afterwards. */
export function useAction() {
  const router = useRouter()
  const { t } = useI18n()
  const [pending, start] = useTransition()
  const run = useCallback(
    <D,>(action: () => Promise<ActionResult<D>>, options: { success?: string; onSuccess?: (data?: D) => void; onError?: (message: string) => void } = {}) =>
      start(async () => {
        try {
          const result = await action()
          if (!result.ok) { toast.error(result.error); options.onError?.(result.error); return }
          if (options.success) toast.success(options.success)
          options.onSuccess?.(result.data)
          router.refresh()
        } catch {
          toast.error(t('সংযোগ বিচ্ছিন্ন হয়েছে। আবার চেষ্টা করুন।', 'The connection dropped. Try again.'))
        }
      }),
    [router, t],
  )
  return { run, pending }
}
