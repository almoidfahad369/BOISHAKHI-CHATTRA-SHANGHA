import Link from 'next/link'
import { getI18n } from '@/lib/i18n-server'
import { buttonVariants } from './button'

export async function Pager({ page, size, total, base }: { page: number; size: number; total: number; base: string }) {
  const { t, f } = await getI18n(); const pages = Math.ceil(total / size)
  if (pages <= 1) return null
  const href = (p: number) => `${base}${base.includes('?') ? '&' : '?'}page=${p}`
  const link = buttonVariants({ variant: 'outline', size: 'sm' })
  return (
    <nav aria-label={t('পাতা', 'Pages')} className="mt-8 flex items-center justify-center gap-4">
      {page > 1 && <Link href={href(page - 1)} className={link}>{t('আগের পাতা', 'Previous')}</Link>}
      <span className="text-muted-foreground">{t(`${f.num(pages)} পাতার ${f.num(page)}`, `Page ${page} of ${pages}`)}</span>
      {page < pages && <Link href={href(page + 1)} className={link}>{t('পরের পাতা', 'Next')}</Link>}
    </nav>
  )
}
