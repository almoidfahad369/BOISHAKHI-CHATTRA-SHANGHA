import 'server-only'
import { adminDb } from './supabase/server'
import type { Row } from './utils'

const emailReady = () => !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM
const smsReady = () => !!process.env.SMS_API_URL && !!process.env.SMS_API_KEY
export const channelStatus = () => ({ email: emailReady(), sms: smsReady() })

const sendEmail = (m: Row) =>
  fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': m.id },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [m.recipient], subject: m.subject, text: `${m.body}\n\n${process.env.NEXT_PUBLIC_SITE_URL ?? ''}` }),
    signal: AbortSignal.timeout(10_000),
  })

const sendSms = (m: Row) =>
  fetch(process.env.SMS_API_URL!, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: process.env.SMS_API_KEY, senderid: process.env.SMS_SENDER_ID, number: `88${m.recipient}`, message: m.body }),
    signal: AbortSignal.timeout(10_000),
  })

/** Sends queued email and SMS. Channels without credentials keep their messages queued. */
export async function dispatchOutbox(limit = 20) {
  const channels = [emailReady() && 'email', smsReady() && 'sms'].filter(Boolean)
  if (!channels.length) return { sent: 0, failed: 0 }
  const client = adminDb()
  const { data } = await client.rpc('claim_outbox', { p_channels: channels, p_limit: limit })
  const result = { sent: 0, failed: 0 }
  await Promise.all(((data ?? []) as Row[]).map(async (m) => {
    try {
      const response = await (m.channel === 'email' ? sendEmail(m) : sendSms(m))
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      await client.from('notification_outbox').update({ status: 'sent', sent_at: new Date().toISOString(), last_error: null }).eq('id', m.id)
      result.sent++
    } catch (error) {
      await client.from('notification_outbox').update({ status: m.attempts >= 5 ? 'failed' : 'queued', last_error: String(error).slice(0, 300) }).eq('id', m.id)
      result.failed++
    }
  }))
  return result
}
