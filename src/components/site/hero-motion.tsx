'use client'
import { motion, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'

export function HeroCrest() {
  const still = useReducedMotion()
  return (
    <motion.img src="/images/logo.png" alt="" width={400} height={400} fetchPriority="high" className="mx-auto w-40 drop-shadow-[0_18px_40px_rgba(0,0,0,.55)] sm:w-56 lg:w-full lg:max-w-[23rem]"
      initial={still ? false : { opacity: 0, rotate: -14, scale: 0.88 }} animate={{ opacity: 1, rotate: 0, scale: 1 }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} />
  )
}
export function Rise({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const still = useReducedMotion()
  return <motion.div className={className} initial={still ? false : { y: 18 }} animate={{ y: 0 }} transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }}>{children}</motion.div>
}
