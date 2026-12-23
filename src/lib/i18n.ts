import type { Row } from './utils'

export type Locale = 'bn' | 'en'
export type T = (bn: string, en: string) => string
export const LOCALE_COOKIE = 'bcs-locale'
export const TIME_ZONE = 'Asia/Dhaka'

/** Bengali is the default. Every label is written as a co-located (Bengali, English) pair. */
export const makeT = (locale: Locale): T => (bn, en) => (locale === 'en' ? en : bn)

const tag = (l: Locale) => (l === 'en' ? 'en-GB' : 'bn-BD')

export function makeFormat(locale: Locale) {
  const date = (options: Intl.DateTimeFormatOptions) => {
    const f = new Intl.DateTimeFormat(tag(locale), { timeZone: TIME_ZONE, ...options })
    return (v: string | Date | null | undefined) => (v ? f.format(new Date(v)) : '—')
  }
  const num = (v: number | string | null | undefined, digits?: number) =>
    v === null || v === undefined || v === '' ? '—' : new Intl.NumberFormat(tag(locale), digits === undefined ? { maximumFractionDigits: 2 } : { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(v))
  const digits = (v: string | number) => (locale === 'en' ? String(v) : String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]))
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', hourCycle: 'h23' })
  const minute = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, minute: 'numeric' })
  /** Bengali names the part of the day ("বিকাল ৩:০০") where English uses am/pm. */
  const time = (v: string | Date | null | undefined) => {
    if (!v) return '—'
    const h = Number(hour.format(new Date(v))); const clock = `${h % 12 || 12}:${minute.format(new Date(v)).padStart(2, '0')}`
    if (locale === 'en') return `${clock} ${h < 12 ? 'am' : 'pm'}`
    const part = h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকাল' : h < 20 ? 'সন্ধ্যা' : 'রাত'
    return `${part} ${digits(clock)}`
  }
  const dayMonth = date({ day: 'numeric', month: 'short' })
  return {
    num, digits, time, dayMonth,
    money: (v: number | string | null | undefined) => `৳${num(v)}`,
    date: date({ day: 'numeric', month: 'short', year: 'numeric' }),
    day: date({ day: 'numeric' }),
    month: date({ month: 'short' }),
    monthYear: date({ month: 'long', year: 'numeric' }),
    dateTime: (v: string | Date | null | undefined) => (v ? `${dayMonth(v)}, ${time(v)}` : '—'),
    overs: (balls: number) => digits(`${Math.floor(balls / 6)}.${balls % 6}`),
    /** Picks `${key}_en` in English when it is filled in, otherwise the Bengali value. */
    pick: (row: Row | null | undefined, key = 'name'): string => (row ? (locale === 'en' && row[`${key}_en`]) || row[`${key}_bn`] || row[`${key}_en`] || '' : ''),
  }
}
export type Format = ReturnType<typeof makeFormat>

export const toLocalInput = (iso: string | null | undefined) => (iso ? new Date(new Date(iso).getTime() + 6 * 3600_000).toISOString().slice(0, 16) : '')
export const fromLocalInput = (value: string) => (value ? `${value.slice(0, 16)}:00+06:00` : null)
export const todayInDhaka = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10)
