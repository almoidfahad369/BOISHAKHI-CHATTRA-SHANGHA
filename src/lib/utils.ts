import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))
export type Row = Record<string, any>
export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string }
