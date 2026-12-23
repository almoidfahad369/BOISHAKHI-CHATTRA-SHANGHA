import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { bplNeed } from '@/lib/bpl/access'
import { AUTH_COOKIE, SUPABASE_ANON_KEY, serverSupabaseUrl } from '@/lib/env'

/** Refreshes the session cookie, keeps signed-out visitors away from private areas and checks the role on every BPL route. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })
  const supabase = createServerClient(serverSupabaseUrl(), SUPABASE_ANON_KEY, {
    cookieOptions: { name: AUTH_COOKIE },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of list) response.cookies.set(name, value, options)
      },
    },
  })
  const { data } = await supabase.auth.getUser()
  const path = request.nextUrl.pathname; const api = path.startsWith('/api/'); const need = bplNeed(path)
  if (!data.user && api) return NextResponse.json({ ok: false, code: 'SIGNED_OUT', error: 'Log in to continue.' }, { status: 401 })
  if (!data.user) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}`
    return NextResponse.redirect(url)
  }
  if (need) {
    const { data: access } = await supabase.rpc('my_access')
    if (!access?.permissions?.some((p: string) => (need as string[]).includes(p))) {
      if (api) return NextResponse.json({ ok: false, code: 'FORBIDDEN', error: 'You do not have permission to do this.' }, { status: 403 })
      const url = request.nextUrl.clone(); url.pathname = '/admin'; url.search = '?denied=1'
      return NextResponse.redirect(url)
    }
  }
  return response
}

export const config = { matcher: ['/portal/:path*', '/admin/:path*', '/api/admin/bpl/:path*', '/api/scorer/:path*'] }
