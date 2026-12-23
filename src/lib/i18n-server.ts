import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { LOCALE_COOKIE, makeFormat, makeT, type Locale } from './i18n'

export const getI18n = cache(async () => {
  const locale: Locale = (await cookies()).get(LOCALE_COOKIE)?.value === 'en' ? 'en' : 'bn'
  return { locale, t: makeT(locale), f: makeFormat(locale) }
})
