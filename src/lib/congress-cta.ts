export type CongressHeroState = {
  hasActiveEdition: boolean
  paymentsEnabled: boolean
  workshopsVisible: boolean
}

/**
 * The /congres hero leads to whatever a visitor can act on right now: tickets,
 * then the workshop list, and between editions the archive rather than an empty
 * "not published" page.
 */
export function congressHeroAction({ hasActiveEdition, paymentsEnabled, workshopsVisible }: CongressHeroState): { href: string; label: string } {
  if (hasActiveEdition && paymentsEnabled) return { href: '/congres/info', label: 'Cumpără bilet' }
  if (hasActiveEdition && workshopsVisible) return { href: '/congres/workshops', label: 'Descoperă atelierele' }
  return { href: '/congres/editii', label: 'Ediția 2025 — arhivă' }
}
