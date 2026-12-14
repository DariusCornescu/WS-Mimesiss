// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MobileTabBar, { isTabBarHidden, tabsFor } from '../../src/components/navigation/MobileTabBar'
import { writeStaffHint } from '../../src/lib/staff-hint'

const mockState = vi.hoisted(() => ({ pathname: '/' }))

vi.mock('next/navigation', () => ({ usePathname: () => mockState.pathname }))
vi.mock('next/link', () => ({
  default: ({ href, children, prefetch: _prefetch, ...props }: ComponentProps<'a'> & { href: string; prefetch?: boolean }) => (
    <a href={href} {...props}>{children}</a>
  ),
}))

describe('MobileTabBar', () => {
  beforeEach(() => { mockState.pathname = '/'; window.sessionStorage.clear() })
  afterEach(cleanup)

  it('offers home, events, ticket and account to attendees', () => {
    render(<MobileTabBar />)
    expect(screen.getAllByRole('link').map(link => link.textContent)).toEqual(['Acasă', 'Evenimente', 'Bilet', 'Cont'])
    expect(screen.getByRole('link', { name: 'Bilet' })).toHaveAttribute('href', '/dashboard/tickets')
  })

  it('marks the tab for the current section', () => {
    mockState.pathname = '/congres/workshops'
    render(<MobileTabBar />)
    expect(screen.getByRole('link', { name: 'Evenimente' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Acasă' })).not.toHaveAttribute('aria-current')
  })

  it('adds the scanner once the account area records a staff role, and drops it on sign-out', () => {
    render(<MobileTabBar />)
    expect(screen.queryByRole('link', { name: 'Scanează' })).not.toBeInTheDocument()
    act(() => writeStaffHint(true))
    expect(screen.getByRole('link', { name: 'Scanează' })).toHaveAttribute('href', '/dashboard/moderator/scan')
    act(() => writeStaffHint(false))
    expect(screen.queryByRole('link', { name: 'Scanează' })).not.toBeInTheDocument()
  })

  it('steps aside for full-screen flows', () => {
    for (const path of ['/auth/login', '/payment', '/payment/success', '/dashboard/moderator/scan', '/sign-in/factor-one']) {
      expect(isTabBarHidden(path)).toBe(true)
    }
    for (const path of ['/', '/dashboard', '/dashboard/tickets', '/proiecte/path', '/paymentx']) {
      expect(isTabBarHidden(path)).toBe(false)
    }
    mockState.pathname = '/payment'
    const { container } = render(<MobileTabBar />)
    expect(container).toBeEmptyDOMElement()
  })

  it('keeps the account tab off ticket and scanner pages', () => {
    const account = tabsFor(true).find(tab => tab.label === 'Cont')!
    expect(account.isActive('/dashboard/profile')).toBe(true)
    expect(account.isActive('/admin/users')).toBe(true)
    expect(account.isActive('/dashboard/tickets')).toBe(false)
    expect(account.isActive('/dashboard/moderator/scan')).toBe(false)
  })
})
