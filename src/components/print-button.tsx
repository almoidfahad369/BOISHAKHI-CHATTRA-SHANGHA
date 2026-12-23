'use client'
import { Printer } from 'lucide-react'
import { useI18n } from './i18n-provider'
import { Button } from './ui/button'

export function PrintButton() { const { t } = useI18n(); return <Button onClick={() => window.print()}><Printer aria-hidden />{t('প্রিন্ট বা PDF', 'Print or save PDF')}</Button> }
