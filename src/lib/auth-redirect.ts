/** Choose a safe post-login destination without sending a non-staff member to the admin area. */
export function postLoginPath(next: string | null, staff: boolean): string {
  const fallback = staff ? '/admin' : '/portal'
  if (!next) return fallback
  const path = next.split(/[?#]/, 1)[0]
  const adminPath = path === '/admin' || path.startsWith('/admin/') || path === '/api/admin' || path.startsWith('/api/admin/')
  if (!staff && adminPath) return fallback
  return next
}
