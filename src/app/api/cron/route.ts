import { timingSafeEqual } from 'node:crypto'
import { dispatchOutbox } from '@/lib/notify'
import { adminDb } from '@/lib/supabase/server'

/** Called by Vercel Cron: queues reminders for matches in the next 26 hours, then sends what is waiting. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET; const given = Buffer.from(request.headers.get('authorization') ?? ''); const expected = Buffer.from(`Bearer ${secret}`)
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) return new Response('Unauthorized', { status: 401 })
  const { data: reminders, error } = await adminDb().rpc('enqueue_match_reminders')
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ reminders, ...(await dispatchOutbox(200)) })
}
