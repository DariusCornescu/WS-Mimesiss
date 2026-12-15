import { afterEach, describe, expect, it, vi } from 'vitest'

const getPublishedProjects = vi.hoisted(() => vi.fn())
vi.mock('@/lib/projects', () => ({ getPublishedProjects }))

import sitemap from '@/app/sitemap'
import robots from '@/app/robots'

afterEach(() => getPublishedProjects.mockReset())

describe('sitemap', () => {
  it('lists current public routes on the canonical domain and adds published projects once', async () => {
    getPublishedProjects.mockResolvedValue([{ href: '/proiecte/mimesiss' }, { href: '/proiecte/voluntariat' }])
    const urls = (await sitemap()).map(entry => entry.url)

    expect(urls).toContain('https://asmm.ro')
    expect(urls).toContain('https://asmm.ro/congres/info')
    expect(urls).toContain('https://asmm.ro/proiecte/voluntariat')
    expect(urls.filter(url => url === 'https://asmm.ro/proiecte/mimesiss')).toHaveLength(1)
    expect(urls.every(url => url.startsWith('https://asmm.ro'))).toBe(true)
  })

  it('leaves out account, payment and redirecting legacy routes', async () => {
    getPublishedProjects.mockResolvedValue([])
    const paths = (await sitemap()).map(entry => new URL(entry.url).pathname)

    for (const path of ['/payment', '/dashboard', '/auth/reset-password', '/unauthorized', '/workshops', '/info', '/gallery']) {
      expect(paths).not.toContain(path)
    }
  })

  it('still lists the fixed routes when the database is unavailable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    getPublishedProjects.mockRejectedValue(new Error('offline'))
    expect((await sitemap()).length).toBeGreaterThan(10)
  })
})

describe('robots', () => {
  it('points crawlers at the sitemap on the same domain and keeps private areas out', () => {
    const result = robots()
    expect(result.sitemap).toBe('https://asmm.ro/sitemap.xml')
    const rules = Array.isArray(result.rules) ? result.rules[0] : result.rules
    expect(rules.disallow).toEqual(expect.arrayContaining(['/admin/', '/api/', '/dashboard/', '/payment']))
  })
})
