import { Skeleton } from '@/components/ui/display'

export default function Loading() {
  return <div role="status"><span className="sr-only">লোড হচ্ছে</span><Skeleton className="h-10 w-56 bg-border" /><div className="mt-6 grid gap-4 md:grid-cols-3"><Skeleton className="h-36 bg-border/70" /><Skeleton className="h-36 bg-border/70" /><Skeleton className="h-36 bg-border/70" /></div><Skeleton className="mt-4 h-72 bg-border/70" /></div>
}
