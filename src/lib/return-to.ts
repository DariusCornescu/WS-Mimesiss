/**
 * Return-to URLs for the sign-in flow.
 *
 * A visitor sent to the login page from a protected page (checkout, a staff
 * QR scan) carries the page they came from in `redirect_url`, the same
 * parameter the auth middleware appends. The value is attacker-controlled, so
 * it is only ever used after `safeReturnPath` reduced it to a path on this
 * site: never another origin, never a protocol-relative or backslash URL, and
 * never an auth page (which would loop).
 */
export const RETURN_PARAM = 'redirect_url'

const MAX_LENGTH = 2048
// Any base works: it only lets URL() resolve the path so we can compare origins.
const BASE = 'http://return-to.invalid'
const AUTH_PATHS = /^\/(auth|sign-in|sign-up)(\/|$|\?|#)/i

export function safeReturnPath(value: unknown, origin?: string): string | null {
  if (typeof value !== 'string' || !value || value.length > MAX_LENGTH) return null
  // Control characters and backslashes are rewritten by browsers in ways that
  // can turn a path into another host (`/\evil.com`), so reject them outright.
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return null

  let candidate = value
  if (!value.startsWith('/')) {
    // The auth middleware sends absolute URLs; accept them only for our origin.
    if (!origin) return null
    let absolute: URL
    try {
      absolute = new URL(value)
    } catch {
      return null
    }
    if (absolute.origin !== origin) return null
    candidate = absolute.pathname + absolute.search + absolute.hash
  }

  if (!candidate.startsWith('/') || candidate.startsWith('//')) return null

  let resolved: URL
  try {
    resolved = new URL(candidate, BASE)
  } catch {
    return null
  }
  if (resolved.origin !== BASE) return null

  const path = resolved.pathname + resolved.search + resolved.hash
  if (!path.startsWith('/') || path.startsWith('//') || AUTH_PATHS.test(path)) return null
  return path
}

/** Appends a validated return path to an internal URL; drops it when unsafe. */
export function withReturnTo(path: string, returnTo: unknown): string {
  const safe = safeReturnPath(returnTo)
  if (!safe) return path
  const separator = path.includes('?') ? '&' : '?'
  return `${path}${separator}${RETURN_PARAM}=${encodeURIComponent(safe)}`
}

export function loginUrl(returnTo?: unknown): string {
  return withReturnTo('/auth/login', returnTo)
}

export function completeProfileUrl(returnTo?: unknown): string {
  return withReturnTo('/auth/complete-profile', returnTo)
}

/** Reads the return path from the current browser URL. Client-only. */
export function readReturnTo(): string | null {
  if (typeof window === 'undefined') return null
  const value = new URLSearchParams(window.location.search).get(RETURN_PARAM)
  return safeReturnPath(value, window.location.origin)
}
