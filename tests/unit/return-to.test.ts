import { afterEach, describe, expect, it } from 'vitest'
import { completeProfileUrl, loginUrl, readReturnTo, safeReturnPath, withReturnTo } from '@/lib/return-to'

describe('safeReturnPath', () => {
  it.each([
    ['/payment', '/payment'],
    ['/payment/success?payment_intent=pi_123', '/payment/success?payment_intent=pi_123'],
    ['/qr/user_abc', '/qr/user_abc'],
    ['/dashboard/moderator/scan#top', '/dashboard/moderator/scan#top'],
  ])('keeps the same-site path %s', (value, expected) => {
    expect(safeReturnPath(value)).toBe(expected)
  })

  it.each([
    'https://evil.example/payment',
    '//evil.example/payment',
    '/\\evil.example',
    '\\\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    'javascript:alert(1)',
    'payment',
    '',
    '/auth/login',
    '/auth/complete-profile?redirect_url=/payment',
    '/sign-in',
    '/sign-up/verify',
    '/' + 'a'.repeat(3000),
  ])('rejects %j', value => {
    expect(safeReturnPath(value)).toBeNull()
  })

  it('rejects non-string values', () => {
    expect(safeReturnPath(undefined)).toBeNull()
    expect(safeReturnPath(['/payment'])).toBeNull()
  })

  it('accepts absolute URLs only for the given origin, reduced to a path', () => {
    expect(safeReturnPath('https://site.example/dashboard/moderator/scan?x=1', 'https://site.example')).toBe('/dashboard/moderator/scan?x=1')
    expect(safeReturnPath('https://evil.example/dashboard', 'https://site.example')).toBeNull()
    expect(safeReturnPath('https://site.example.evil.example/', 'https://site.example')).toBeNull()
    expect(safeReturnPath('https://site.example/dashboard')).toBeNull()
    expect(safeReturnPath('https://site.example/auth/login', 'https://site.example')).toBeNull()
  })
})

describe('return URL builders', () => {
  it('encodes a safe path into the login and onboarding URLs', () => {
    expect(loginUrl('/payment')).toBe('/auth/login?redirect_url=%2Fpayment')
    expect(completeProfileUrl('/qr/u1')).toBe('/auth/complete-profile?redirect_url=%2Fqr%2Fu1')
    expect(withReturnTo('/auth/sso-callback?x=1', '/payment')).toBe('/auth/sso-callback?x=1&redirect_url=%2Fpayment')
  })

  it('drops unsafe or missing return paths', () => {
    expect(loginUrl()).toBe('/auth/login')
    expect(loginUrl('https://evil.example')).toBe('/auth/login')
    expect(completeProfileUrl('//evil.example')).toBe('/auth/complete-profile')
  })
})

describe('readReturnTo', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('reads a relative or same-origin return path from the address bar', () => {
    window.history.replaceState(null, '', '/auth/login?redirect_url=%2Fpayment')
    expect(readReturnTo()).toBe('/payment')
    window.history.replaceState(null, '', `/auth/login?redirect_url=${encodeURIComponent(window.location.origin + '/dashboard/tickets')}`)
    expect(readReturnTo()).toBe('/dashboard/tickets')
  })

  it('ignores another origin', () => {
    window.history.replaceState(null, '', '/auth/login?redirect_url=https%3A%2F%2Fevil.example%2F')
    expect(readReturnTo()).toBeNull()
  })
})
