import { describe, expect, it } from 'vitest'
import { isPublicPath, needsAccountProvider } from '@/lib/public-routes'

describe('isPublicPath', () => {
  it.each(['/', '/despre', '/contact', '/proiecte', '/proiecte/un-proiect', '/congres', '/congres/program', '/termeni-si-conditii', '/politica-de-confidentialitate'])(
    'treats %s as a public surface',
    path => expect(isPublicPath(path)).toBe(true)
  )

  it.each(['/dashboard', '/admin', '/auth/login', '/despre-noi', '/congresx', '/contactare', ''])(
    'does not treat %s as a public surface',
    path => expect(isPublicPath(path)).toBe(false)
  )
})

describe('needsAccountProvider', () => {
  it.each(['/congres/workshops/abc123', '/dashboard', '/payment', '/auth/login'])(
    'mounts the account provider on %s',
    path => expect(needsAccountProvider(path)).toBe(true)
  )

  it.each(['/', '/congres', '/congres/workshops', '/congres/program', '/proiecte/path'])(
    'keeps %s free of the account provider',
    path => expect(needsAccountProvider(path)).toBe(false)
  )
})
