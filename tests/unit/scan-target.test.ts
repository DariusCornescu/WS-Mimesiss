import { describe, expect, it } from 'vitest'
import { cameraErrorMessage, parseScan, scanTarget } from '@/lib/scan-target'

describe('parseScan', () => {
  it('tells tickets and personal codes apart', () => {
    expect(parseScan('https://asmm.ro/ticket/64b7f0c2a1b2c3d4e5f60718?x=1')).toEqual({ kind: 'ticket', id: '64b7f0c2a1b2c3d4e5f60718' })
    expect(parseScan('https://asmm.ro/qr/user_2abc')).toEqual({ kind: 'person', id: 'user_2abc' })
    expect(parseScan('https://asmm.ro/ticket/nope')).toBeNull()
  })
})

describe('scanTarget', () => {
  it('opens the ticket page for an issued ticket code', () => {
    expect(scanTarget('https://asmm.ro/ticket/64b7f0c2a1b2c3d4e5f60718')).toBe('/dashboard/moderator/tickets/64b7f0c2a1b2c3d4e5f60718')
    expect(scanTarget('https://asmm.ro/ticket/64b7f0c2a1b2c3d4e5f60718/?x=1')).toBe('/dashboard/moderator/tickets/64b7f0c2a1b2c3d4e5f60718')
  })

  it('opens the attendance page for a personal code', () => {
    expect(scanTarget('https://asmm.ro/qr/user_2abcDEF')).toBe('/dashboard/moderator/attendance/user_2abcDEF')
  })

  it('rejects codes that are neither', () => {
    expect(scanTarget('https://example.com/poster')).toBeNull()
    expect(scanTarget('https://asmm.ro/ticket/not-an-id')).toBeNull()
    expect(scanTarget('https://asmm.ro/qr/%2e%2e')).toBeNull()
    expect(scanTarget('')).toBeNull()
  })
})

describe('cameraErrorMessage', () => {
  it('explains how to re-enable a denied permission', () => {
    expect(cameraErrorMessage('NotAllowedError')).toMatch(/setările site-ului/)
    expect(cameraErrorMessage('NotFoundError')).toMatch(/Nu am găsit nicio cameră/)
    expect(cameraErrorMessage(undefined)).toMatch(/Reîncercați/)
  })
})
