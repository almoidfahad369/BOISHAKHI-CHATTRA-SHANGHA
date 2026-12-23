import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Empty } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'

export default async function NotFound() {
  const { t } = await getI18n()
  return (
    <main id="main" className="grid min-h-[70dvh] place-items-center">
      <Empty title={t('পাতাটি পাওয়া যায়নি', 'Page not found')} action={<Button asChild><Link href="/">{t('হোম পাতায় যান', 'Go to the home page')}</Link></Button>}>{t('ঠিকানা ভুল হতে পারে, অথবা পাতাটি সরানো হয়েছে।', 'The address may be wrong, or the page was moved.')}</Empty>
    </main>
  )
}
