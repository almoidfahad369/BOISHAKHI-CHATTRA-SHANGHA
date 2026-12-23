'use client'
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { makeFormat, makeT, type Format, type Locale, type T } from '@/lib/i18n'

const Context = createContext<{ locale: Locale; t: T; f: Format } | null>(null)

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const value = useMemo(() => ({ locale, t: makeT(locale), f: makeFormat(locale) }), [locale])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useI18n() {
  const value = useContext(Context)
  if (!value) throw new Error('useI18n must be used inside I18nProvider')
  return value
}
