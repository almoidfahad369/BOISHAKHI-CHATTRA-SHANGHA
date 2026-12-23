const PUBLIC_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ''
export const AUTH_COOKIE = 'bcs-auth'
export const IS_DEMO = process.env.NEXT_PUBLIC_DEMO === '1'

export const serverSupabaseUrl = () => {
  const url = process.env.SUPABASE_INTERNAL_URL || PUBLIC_URL
  if (!url || !SUPABASE_ANON_KEY) throw new Error('Supabase is not configured. Copy .env.example to .env.local and fill in the values.')
  return url
}
export const browserSupabaseUrl = () => (PUBLIC_URL.startsWith('/') ? `${window.location.origin}${PUBLIC_URL}` : PUBLIC_URL)

/** Media is stored in the database as "bucket/path" so that moving projects never breaks links. */
export const mediaUrl = (path: string | null | undefined) =>
  !path ? null : /^https?:\/\//.test(path) ? path : `${PUBLIC_URL}/storage/v1/object/public/${path}`

/** Signed URLs come back with the internal host during local development. */
export const publicHost = (url: string) => (process.env.SUPABASE_INTERNAL_URL ? url.replace(process.env.SUPABASE_INTERNAL_URL, PUBLIC_URL) : url)
