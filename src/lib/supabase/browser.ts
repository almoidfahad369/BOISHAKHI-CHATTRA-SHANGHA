'use client'
import { createBrowserClient } from '@supabase/ssr'
import { AUTH_COOKIE, SUPABASE_ANON_KEY, browserSupabaseUrl } from '@/lib/env'

export const browserDb = () => createBrowserClient(browserSupabaseUrl(), SUPABASE_ANON_KEY, { cookieOptions: { name: AUTH_COOKIE } })
