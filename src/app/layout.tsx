import '@fontsource/hind-siliguri/400.css'
import '@fontsource/hind-siliguri/500.css'
import '@fontsource/hind-siliguri/600.css'
import '@fontsource/hind-siliguri/700.css'
import '@fontsource-variable/anek-bangla/wght.css'
import './globals.css'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { Toaster } from 'sonner'
import { I18nProvider } from '@/components/i18n-provider'
import { IS_DEMO } from '@/lib/env'
import { getI18n } from '@/lib/i18n-server'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  const name = t('বৈশাখী ছাত্র সংঘ', 'Boishakhi Chhatra Shangha')
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
    title: { default: `${name}, ${t('পূর্বধলা, নেত্রকোনা', 'Purbadhala, Netrakona')}`, template: `%s | ${name}` },
    description: t('পূর্বধলা, নেত্রকোনার ক্রীড়া সংগঠন। টুর্নামেন্ট, লাইভ স্কোর, নোটিশ ও সদস্য নিবন্ধন।', 'A sports club in Purbadhala, Netrakona. Tournaments, live scores, notices and membership.'),
  }
}
export const viewport: Viewport = { themeColor: '#06351a' }

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { locale, t } = await getI18n()
  return (
    <html lang={locale}>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-gold focus:px-4 focus:py-2 focus:font-semibold focus:text-[#10231a]">{t('মূল অংশে যান', 'Skip to content')}</a>
        <I18nProvider locale={locale}>
          {IS_DEMO && <p className="no-print bg-gold px-4 py-1 text-center text-[0.95rem] font-medium text-[#10231a]">{t('ডেমো সংস্করণ: এখানকার নাম, ছবি ও ফলাফল কাল্পনিক', 'Demo version: the names, photos and results here are fictional')}</p>}
          {children}
          <Toaster position="top-center" richColors closeButton toastOptions={{ style: { fontFamily: 'var(--font-sans)', fontSize: '1rem' } }} />
        </I18nProvider>
      </body>
    </html>
  )
}
