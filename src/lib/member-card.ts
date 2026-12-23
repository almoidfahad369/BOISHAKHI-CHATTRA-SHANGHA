import 'server-only'
import { headers } from 'next/headers'
import QRCode from 'qrcode'
import { publicHost } from './env'
import { db } from './supabase/server'
import type { Row } from './utils'

export async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')
  const h = await headers()
  return `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('x-forwarded-host') ?? h.get('host')}`
}

/** Private member files are only reachable through links that expire after ten minutes. */
export async function privateUrl(path: string | null | undefined) {
  if (!path) return null
  const { data } = await (await db()).storage.from('member-docs').createSignedUrl(path.replace('member-docs/', ''), 600)
  return data ? publicHost(data.signedUrl) : null
}

/** The photo and QR are embedded, so the card can be saved as PNG or PDF without cross-origin problems. */
export async function cardData(m: Row, area: Row | null) {
  const { data: file } = await (await db()).storage.from('member-docs').download(String(m.photo_url).replace('member-docs/', ''))
  const photo = file ? `data:${file.type || 'image/jpeg'};base64,${Buffer.from(await file.arrayBuffer()).toString('base64')}` : null
  const link = `${await siteUrl()}/verify/${m.card_token}`
  return { photo, qr: await QRCode.toDataURL(link, { margin: 1, width: 420, color: { dark: '#06351a' } }), link, id: m.membership_id as string, name_bn: m.full_name_bn as string, name_en: m.full_name_en as string, type: m.membership_type as string, blood: (m.blood_group ?? '') as string, area_bn: area?.name_bn ?? '', area_en: area?.name_en ?? '', joined: m.joined_date as string, mobile: m.mobile as string }
}
export type CardData = Awaited<ReturnType<typeof cardData>>
