import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

export const SectionHead = ({ title, href, more }: { title: string; href?: string; more?: string }) => (
  <div className="mb-5 flex items-end justify-between gap-4">
    <h2 className="text-3xl">{title}</h2>
    {href && <Link href={href} className="group inline-flex items-center gap-1.5 whitespace-nowrap py-1 font-semibold text-primary underline-offset-4 hover:underline">{more}<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden /></Link>}
  </div>
)
