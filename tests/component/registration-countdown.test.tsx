// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RegistrationCountdown from '../../src/components/RegistrationCountdown'

const epoch = (iso: string) => Math.floor(Date.parse(iso) / 1000)
const start = '2026-11-30T00:00:00Z'
const deadline = '2026-12-03T00:00:00Z'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('RegistrationCountdown', () => {
  it('renders the real phase on the server instead of a closed banner', () => {
    const before = renderToString(<RegistrationCountdown startTime={start} deadline={deadline} renderedAt={epoch('2026-11-28T00:00:00Z')} />)
    expect(before).toContain('se deschid în')
    expect(before).not.toContain('s-au încheiat')
    const open = renderToString(<RegistrationCountdown startTime={start} deadline={deadline} renderedAt={epoch('2026-12-01T00:00:00Z')} />)
    expect(open).toContain('Timp rămas pentru înregistrări')
    expect(open).not.toContain('s-au încheiat')
  })

  it('does not promise open conferences before the start', () => {
    vi.setSystemTime(new Date('2026-11-28T00:00:00Z'))
    render(<RegistrationCountdown startTime={start} deadline={deadline} renderedAt={epoch('2026-11-28T00:00:00Z')} />)
    expect(screen.queryByText(/Conferințele rămân deschise/)).not.toBeInTheDocument()
  })

  it('shows the closed banner only after the deadline', () => {
    vi.setSystemTime(new Date('2026-12-04T00:00:00Z'))
    render(<RegistrationCountdown startTime={start} deadline={deadline} renderedAt={epoch('2026-12-04T00:00:00Z')} />)
    expect(screen.getByText('Înregistrările la workshop-uri s-au încheiat')).toBeInTheDocument()
  })
})
