import { describe, expect, it } from 'vitest'
import { DEFAULT_SITE_URL, resolveSiteUrl } from '@/lib/site'

describe('resolveSiteUrl', () => {
  it('defaults to the production domain', () => {
    expect(resolveSiteUrl(undefined)).toBe(DEFAULT_SITE_URL)
    expect(resolveSiteUrl('')).toBe(DEFAULT_SITE_URL)
  })

  it('keeps only the origin of a configured URL', () => {
    expect(resolveSiteUrl('https://staging.asmm.ro/')).toBe('https://staging.asmm.ro')
    expect(resolveSiteUrl('http://localhost:3000/path')).toBe('http://localhost:3000')
  })

  it('ignores values that are not http(s) URLs', () => {
    expect(resolveSiteUrl('asmm.ro')).toBe(DEFAULT_SITE_URL)
    expect(resolveSiteUrl('javascript:alert(1)')).toBe(DEFAULT_SITE_URL)
  })
})
