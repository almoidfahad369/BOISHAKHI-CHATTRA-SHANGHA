import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { passwordChangeRequired, validatePasswordReset, withPasswordChangeRequired } from '@/lib/password-security'
import { asRole, createAuthUser, createDatabase } from '../supabase/local/engine.mjs'

describe('password security helpers', () => {
  it('preserves other app metadata and explicitly clears the forced-change flag', () => {
    const original = { provider: 'email', plan: 'free' }
    const forced = withPasswordChangeRequired(original, true)
    expect(forced).toEqual({ provider: 'email', plan: 'free', force_password_change: true })
    expect(passwordChangeRequired(forced)).toBe(true)
    expect(original).toEqual({ provider: 'email', plan: 'free' })
    const cleared = withPasswordChangeRequired(forced, false)
    expect(cleared).toEqual({ provider: 'email', plan: 'free', force_password_change: false })
    expect(passwordChangeRequired(cleared)).toBe(false)
  })

  it('clears a true flag even when Auth merges the metadata update', () => {
    const existing = { provider: 'email', force_password_change: true }
    const merged = { ...existing, ...withPasswordChangeRequired(existing, false) }
    expect(merged.force_password_change).toBe(false)
    expect(passwordChangeRequired(merged)).toBe(false)
  })

  it('validates length, confirmation and input types', () => {
    expect(validatePasswordReset('short', 'short', 10)).toBe('PASSWORD_TOO_SHORT')
    expect(validatePasswordReset('longenough', 'different', 10)).toBe('PASSWORD_MISMATCH')
    expect(validatePasswordReset('longenough', 'longenough', 10)).toBeNull()
    expect(validatePasswordReset(null, null)).toBe('INVALID_INPUT')
  })
})

describe('auth session revocation migration', () => {
  let db: any
  let userId: string
  let sessionId: string
  beforeAll(async () => {
    db = await createDatabase()
    const user = await createAuthUser(db, { email: 'password-reset@test.local', password: 'old-password' })
    userId = user.id
    sessionId = randomUUID()
    await db.query('insert into auth.sessions (id, user_id) values ($1, $2)', [sessionId, userId])
    await db.query('insert into auth.refresh_tokens (token, user_id) values ($1, $2)', [randomUUID(), userId])
  })

  it('validates only the current, unrevoked Auth session', async () => {
    const valid = await asRole(db, 'authenticated', userId, async (tx: any) => (await tx.query('select current_auth_session_valid() as valid')).rows[0].valid, sessionId)
    expect(valid).toBe(true)
    const other = await asRole(db, 'authenticated', userId, async (tx: any) => (await tx.query('select current_auth_session_valid() as valid')).rows[0].valid, randomUUID())
    expect(other).toBe(false)
  })

  it('revokes session and refresh-token rows for the target user', async () => {
    const [result] = await asRole(db, 'service_role', null, async (tx: any) => (await tx.query('select revoke_user_auth_sessions($1) as count', [userId])).rows)
    expect(result.count).toBe(1)
    expect((await db.query('select count(*)::int as count from auth.sessions where user_id = $1', [userId])).rows[0].count).toBe(0)
    expect((await db.query('select count(*)::int as count from auth.refresh_tokens where user_id = $1', [userId])).rows[0].count).toBe(0)
    const revoked = await asRole(db, 'authenticated', userId, async (tx: any) => (await tx.query('select current_auth_session_valid() as valid')).rows[0].valid, sessionId)
    expect(revoked).toBe(false)
  })

  it('does not grant authenticated users permission to revoke sessions', async () => {
    await expect(asRole(db, 'authenticated', userId, async (tx: any) => tx.query('select revoke_user_auth_sessions($1)', [userId]))).rejects.toThrow('permission denied')
  })
})
