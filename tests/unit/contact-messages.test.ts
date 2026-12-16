import { describe, expect, it } from 'vitest'
import { contactMessageSchema, fieldErrors, interestLabel } from '@/lib/contact-messages'

const valid = { name: 'Ana Pop', email: ' Ana@Example.com ', interest: 'volunteer', message: 'Aș vrea să ajut la logistică.' }

describe('contactMessageSchema', () => {
  it('accepts a complete message and normalises the e-mail', () => {
    const parsed = contactMessageSchema.parse(valid)
    expect(parsed.email).toBe('ana@example.com')
    expect(parsed.website).toBe('')
  })

  it('reports one error per invalid field', () => {
    const result = contactMessageSchema.safeParse({ ...valid, name: 'A', email: 'nu-e-email', message: 'scurt' })
    expect(result.success).toBe(false)
    if (result.success) return
    expect(Object.keys(fieldErrors(result.error)).sort()).toEqual(['email', 'message', 'name'])
  })

  it('rejects unknown interests and extra fields', () => {
    expect(contactMessageSchema.safeParse({ ...valid, interest: 'admin' }).success).toBe(false)
    expect(contactMessageSchema.safeParse({ ...valid, status: 'handled' }).success).toBe(false)
  })

  it('caps the message length', () => {
    expect(contactMessageSchema.safeParse({ ...valid, message: 'x'.repeat(2001) }).success).toBe(false)
  })

  it('keeps the honeypot so the route can drop bot submissions', () => {
    expect(contactMessageSchema.parse({ ...valid, website: 'spam.example' }).website).toBe('spam.example')
  })
})

describe('interestLabel', () => {
  it('maps stored values to their Romanian labels', () => {
    expect(interestLabel('idea')).toBe('Am o idee sau un parteneriat')
  })
})
