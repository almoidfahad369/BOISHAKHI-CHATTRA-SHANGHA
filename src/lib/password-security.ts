export const FORCE_PASSWORD_CHANGE = 'force_password_change'

export type PasswordResetInput = {
  password: string
  confirmPassword: string
  force: boolean
  reason?: string
}

/** Only the trusted server-side app_metadata flag is used for this check. */
export function passwordChangeRequired(metadata: unknown): boolean {
  return typeof metadata === 'object' && metadata !== null && (metadata as Record<string, unknown>)[FORCE_PASSWORD_CHANGE] === true
}

/** Preserve all other app metadata while setting or clearing the forced-change flag. */
export function withPasswordChangeRequired(metadata: unknown, required: boolean): Record<string, unknown> {
  const next: Record<string, unknown> = typeof metadata === 'object' && metadata !== null ? { ...(metadata as Record<string, unknown>) } : {}
  if (required) next[FORCE_PASSWORD_CHANGE] = true
  else delete next[FORCE_PASSWORD_CHANGE]
  return next
}

export type PasswordValidationError = 'INVALID_INPUT' | 'PASSWORD_TOO_SHORT' | 'PASSWORD_MISMATCH'

export function validatePasswordReset(password: unknown, confirmPassword: unknown, minLength = 10): PasswordValidationError | null {
  if (typeof password !== 'string' || typeof confirmPassword !== 'string' || password.length > 72 || confirmPassword.length > 72) return 'INVALID_INPUT'
  if (password.length < minLength) return 'PASSWORD_TOO_SHORT'
  if (password !== confirmPassword) return 'PASSWORD_MISMATCH'
  return null
}
