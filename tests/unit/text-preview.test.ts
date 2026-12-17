import { describe, expect, it } from 'vitest'
import { textPreview } from '@/lib/text-preview'
import { pathWorkshops } from '@/lib/path-project'

describe('textPreview', () => {
  it('keeps short text whole', () => {
    expect(textPreview('Scurt.', 220)).toEqual({ preview: 'Scurt.', truncated: false })
    expect(textPreview('a'.repeat(250), 220).truncated).toBe(false)
  })

  it('ends on the first paragraph when it fits', () => {
    const first = 'Primul paragraf are o lungime potrivită pentru o previzualizare și spune despre ce este atelierul, cine îl ține și ce faci.'
    expect(textPreview(`${first}\n\n${'Restul textului. '.repeat(30)}`, 200)).toEqual({ preview: first, truncated: true })
  })

  it('cuts long text at a word boundary with an ellipsis', () => {
    const { preview, truncated } = textPreview('cuvânt '.repeat(80), 100)
    expect(truncated).toBe(true)
    expect(preview.endsWith('cuvânt…')).toBe(true)
    expect(preview.length).toBeLessThanOrEqual(101)
  })

  it('shortens every long PATH workshop description', () => {
    for (const workshop of pathWorkshops.filter(item => item.description.length > 400)) {
      expect(textPreview(workshop.description).preview.length, workshop.slug).toBeLessThan(workshop.description.length)
    }
  })
})
