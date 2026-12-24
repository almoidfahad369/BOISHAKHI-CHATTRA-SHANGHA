import 'server-only'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { AUTH_COOKIE, SUPABASE_ANON_KEY, serverSupabaseUrl } from '@/lib/env'

/** Acts as the signed-in visitor. Row level security applies to every query. */
export const db = cache(async () => {
  const store = await cookies()
  return createServerClient(serverSupabaseUrl(), SUPABASE_ANON_KEY, {
    cookieOptions: { name: AUTH_COOKIE },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options)
        } catch {
          // Server Components cannot write cookies; the proxy refreshes the session instead.
        }
      },
    },
  })
})

/** Reads what any visitor may read. Without cookies, so the answer can be cached for everyone. */
export const publicDb = () => createClient(serverSupabaseUrl(), SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

/** Bypasses row level security. Only for steps that have no signed-in user, always after explicit checks. */
export function adminDb() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured.')
  return createClient(serverSupabaseUrl(), key, { auth: { persistSession: false, autoRefreshToken: false } })
}
