import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { bplNeed } from '@/lib/bpl/access'
import { AUTH_COOKIE, SUPABASE_ANON_KEY, serverSupabaseUrl } from '@/lib/env'
import { passwordChangeRequired } from '@/lib/password-security'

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
  // Access JWTs can remain valid briefly after sign-out. Check Auth's session row too.
  // Older/local databases without the helper retain the existing refresh-token behavior.
  const { data: sessionValid, error: sessionError } = await supabase.rpc('current_auth_session_valid')
  if (!sessionError && sessionValid === false) {
    await supabase.auth.signOut({ scope: 'local' })
    const url = request.nextUrl.clone()
    if (!api) {
      url.pathname = '/login'
      url.search = `?next=${encodeURIComponent(path)}`
      const redirected = NextResponse.redirect(url)
      for (const cookie of response.cookies.getAll()) redirected.cookies.set(cookie)
      return redirected
    }
    const revoked = NextResponse.json({ ok: false, code: 'SIGNED_OUT', error: 'This session has been revoked. Log in again.' }, { status: 401 })
    for (const cookie of response.cookies.getAll()) revoked.cookies.set(cookie)
    return revoked
  }
  const isPasswordChangePage = path === '/change-password' || path === '/change-password/'
  if (passwordChangeRequired(data.user?.app_metadata) && !isPasswordChangePage) {
    if (api) return NextResponse.json({ ok: false, code: 'PASSWORD_CHANGE_REQUIRED', error: 'Change your password before continuing.' }, { status: 403 })
    const url = request.nextUrl.clone()
    url.pathname = '/change-password'
    url.search = ''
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

export const config = { matcher: ['/portal/:path*', '/admin/:path*', '/api/admin/:path*', '/api/scorer/:path*', '/api/export/:path*', '/change-password'] }
