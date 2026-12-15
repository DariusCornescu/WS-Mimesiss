// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Partner } from '../../src/lib/partner-types'

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))

import PartnerManager from '../../src/components/admin/PartnerManager'

const partner: Partner = { id: 'p1', name: 'Spitalul Demo', logo: '/orgs/2.png', category: 'institutional', visible: false, order: 1 }
const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }))
})

describe('PartnerManager', () => {
  it('edits an entry in a sheet and saves it with PATCH', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValueOnce(Response.json({ partner: { ...partner, visible: true } }))
    render(<PartnerManager partners={[partner]} />)

    await user.click(screen.getByRole('button', { name: 'Editează Spitalul Demo' }))
    const sheet = screen.getByRole('dialog', { name: 'Editează intrarea' })
    const name = within(sheet).getByLabelText(/^Nume/)
    expect(name).toHaveValue('Spitalul Demo')

    await user.click(within(sheet).getByLabelText(/Vizibil pe site/))
    await user.click(screen.getByRole('button', { name: 'Salvează modificările' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const [url, options] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/admin/partners')
    expect(options.method).toBe('PATCH')
    expect(JSON.parse(options.body)).toMatchObject({ id: 'p1', visible: true })
    expect(await screen.findByText('Intrarea a fost salvată.')).toBeInTheDocument()
  })

  it('asks for a logo on the field instead of sending a new entry without one', async () => {
    const user = userEvent.setup()
    render(<PartnerManager partners={[]} />)

    await user.click(screen.getByRole('button', { name: 'Salvează intrarea' }))

    expect(fetchMock).not.toHaveBeenCalled()
    const logo = screen.getByLabelText(/^Logo/, { selector: '#partner-draft-logo' })
    expect(logo).toHaveAttribute('aria-invalid', 'true')
    expect(logo).toHaveFocus()
  })
})
