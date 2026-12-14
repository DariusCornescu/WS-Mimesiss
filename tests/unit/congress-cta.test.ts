import { describe, expect, it } from 'vitest'
import { congressHeroAction } from '@/lib/congress-cta'

describe('congressHeroAction', () => {
  it('sends visitors to the archive between editions, whatever the other flags say', () => {
    expect(congressHeroAction({ hasActiveEdition: false, paymentsEnabled: true, workshopsVisible: true })).toEqual({ href: '/congres/editii', label: 'Ediția 2025 — arhivă' })
  })

  it('prefers tickets while an edition is on sale', () => {
    expect(congressHeroAction({ hasActiveEdition: true, paymentsEnabled: true, workshopsVisible: true }).label).toBe('Cumpără bilet')
  })

  it('falls back to the workshop list when only workshops are published', () => {
    expect(congressHeroAction({ hasActiveEdition: true, paymentsEnabled: false, workshopsVisible: true }).href).toBe('/congres/workshops')
  })

  it('does not link to unpublished workshops during an edition', () => {
    expect(congressHeroAction({ hasActiveEdition: true, paymentsEnabled: false, workshopsVisible: false }).href).toBe('/congres/editii')
  })
})
