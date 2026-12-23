'use server'
import { failCode, guard } from '@/lib/action'
import { dispatchOutbox } from '@/lib/notify'
import type { ActionResult } from '@/lib/utils'

export async function sendQueued(): Promise<ActionResult> {
  if (!(await guard('notifications.view'))) return failCode('FORBIDDEN')
  await dispatchOutbox(100)
  return { ok: true }
}
