import type { AuthUserSummary } from '../types/chat'

const TOKEN_STORAGE_KEY = 'token'
const USER_STORAGE_KEY = 'user'

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY)
}

/**
 * Decodes the user id from a standard JWT payload without verifying the signature.
 */
export function parseJwtUserId(token: string | null): number | string | undefined {
  if (!token) return undefined

  try {
    const parts = token.split('.')
    if (parts.length < 2) return undefined

    const base64Url = parts[1]
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const payload = JSON.parse(atob(padded)) as { id?: number | string }

    return payload.id
  } catch {
    return undefined
  }
}

export function readCurrentUser(): AuthUserSummary {
  const tokenUserId = parseJwtUserId(getAuthToken())

  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AuthUserSummary>
      if (parsed.fullName || parsed.emailId || parsed.id !== undefined) {
        return {
          id: parsed.id ?? tokenUserId,
          fullName: parsed.fullName || parsed.emailId || 'ChatMate User',
          emailId: parsed.emailId || 'Signed in',
        }
      }
    }
  } catch {
    // Ignore malformed localStorage entries and fall back to default display.
  }

  return {
    id: tokenUserId,
    fullName: 'ChatMate User',
    emailId: 'Signed in',
  }
}

export function updateStoredUser(partial: Partial<AuthUserSummary>): void {
  const current = readCurrentUser()
  const next: AuthUserSummary = {
    ...current,
    ...partial,
  }
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(next))
}

export function clearAuthSession(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY)
  localStorage.removeItem(USER_STORAGE_KEY)
}
