import { Skeleton } from '@/components/ui/display'
import { getI18n } from '@/lib/i18n-server'

export default async function Loading() {
  const { t } = await getI18n()
  return <div role="status"><span className="sr-only">{t('লোড হচ্ছে', 'Loading')}</span><Skeleton className="h-9 w-52 bg-border" /><div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 bg-border/70" />)}</div><div className="mt-4 grid gap-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16 bg-border/70" />)}</div></div>
}
