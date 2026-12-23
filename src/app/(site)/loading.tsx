import { Skeleton } from '@/components/ui/display'

export default function Loading() {
  return (
    <div className="shell py-10" role="status"><span className="sr-only">লোড হচ্ছে</span>
      <Skeleton className="h-11 w-64" /><Skeleton className="mt-3 h-5 w-full max-w-md" />
      <div className="mt-8 grid gap-4 md:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-44" />)}</div>
    </div>
  )
}
