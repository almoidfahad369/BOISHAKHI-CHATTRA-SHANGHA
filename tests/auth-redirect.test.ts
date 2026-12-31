import { describe, expect, it } from 'vitest'
import { postLoginPath } from '@/lib/auth-redirect'

describe('post-login destination', () => {
  it('keeps a general member in the member portal after a password change', () => {
    expect(postLoginPath(null, false)).toBe('/portal')
    expect(postLoginPath('/admin', false)).toBe('/portal')
    expect(postLoginPath('/admin/members', false)).toBe('/portal')
    expect(postLoginPath('/admin?denied=1', false)).toBe('/portal')
    expect(postLoginPath('/api/admin/audit-logs', false)).toBe('/portal')
  })

  it('preserves a safe member destination', () => {
    expect(postLoginPath('/portal/profile', false)).toBe('/portal/profile')
  })

  it('keeps staff redirects and explicit staff destinations intact', () => {
    expect(postLoginPath(null, true)).toBe('/admin')
    expect(postLoginPath('/admin/members', true)).toBe('/admin/members')
    expect(postLoginPath('/portal', true)).toBe('/portal')
  })
})
