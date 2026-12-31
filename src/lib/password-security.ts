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

/** Preserve other metadata and explicitly set the flag for both merge and replace updates. */
export function withPasswordChangeRequired(metadata: unknown, required: boolean): Record<string, unknown> {
  const next: Record<string, unknown> = typeof metadata === 'object' && metadata !== null ? { ...(metadata as Record<string, unknown>) } : {}
  // Auth metadata updates may merge with existing JSON. Omitting the key would
  // leave an existing true value intact, so always write the boolean value.
  next[FORCE_PASSWORD_CHANGE] = required
  return next
}

export type PasswordValidationError = 'INVALID_INPUT' | 'PASSWORD_TOO_SHORT' | 'PASSWORD_MISMATCH'

export function validatePasswordReset(password: unknown, confirmPassword: unknown, minLength = 10): PasswordValidationError | null {
  if (typeof password !== 'string' || typeof confirmPassword !== 'string' || password.length > 72 || confirmPassword.length > 72) return 'INVALID_INPUT'
  if (password.length < minLength) return 'PASSWORD_TOO_SHORT'
  if (password !== confirmPassword) return 'PASSWORD_MISMATCH'
  return null
}
