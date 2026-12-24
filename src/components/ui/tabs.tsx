'use client'
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

/** URL-driven tabs, so every tab can be shared and the back button works. */
export function TabLinks({ tabs, current, label }: { tabs: { href: string; key: string; label: string; count?: string }[]; current: string; label: string }) {
  const active = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    const el = active.current
    if (el?.parentElement) el.parentElement.scrollLeft = el.offsetLeft - 24
  }, [current])
  return (
    <nav aria-label={label} className="scroll-x mb-6 flex gap-1 border-b [scrollbar-width:none]">
      {tabs.map((tab) => (
        <Link key={tab.key} ref={tab.key === current ? active : undefined} href={tab.href} scroll={false} aria-current={tab.key === current ? 'page' : undefined}
          className={cn('-mb-px whitespace-nowrap border-b-3 focus-visible:outline-offset-[-3px] px-3.5 py-2.5 font-medium', tab.key === current ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>
          {tab.label}{tab.count && <span className="tnum ml-1.5 rounded-sm bg-muted px-1.5 py-0.5 text-sm">{tab.count}</span>}
        </Link>
      ))}
    </nav>
  )
}
