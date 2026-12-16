import { describe, expect, it } from 'vitest'
import { blockHasContent, emptyBlock, MAX_BLOCKS, parseProjectBlocks, projectTemplates, type BlockOf } from '@/lib/project-blocks'
import { parseEditionInput, toDateInput } from '@/lib/project-edition-input'
import { templateExamples } from '@/lib/project-template-examples'

describe('parseProjectBlocks', () => {
  it('treats a missing field as no blocks', () => {
    expect(parseProjectBlocks(null)).toEqual([])
    expect(parseProjectBlocks('')).toEqual([])
  })

  it('accepts every template as it is built, still empty', () => {
    for (const template of projectTemplates) {
      const blocks = template.build()
      expect(parseProjectBlocks(JSON.stringify(blocks))).toHaveLength(blocks.length)
    }
  })

  it('gives each new block a unique id', () => {
    const ids = projectTemplates.flatMap(template => template.build()).map(block => block.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('trims text and keeps the order', () => {
    const blocks = parseProjectBlocks([{ ...emptyBlock('text'), title: '  Despre  ', body: ' Text ' }, emptyBlock('faq')])
    expect(blocks.map(block => block.type)).toEqual(['text', 'faq'])
    expect(blocks[0]).toMatchObject({ title: 'Despre', body: 'Text' })
  })

  it('accepts site pages and https links for buttons', () => {
    for (const href of ['/payment', '/despre#implica-te', 'https://forms.example.org/x?a=1']) {
      expect(parseProjectBlocks([{ ...emptyBlock('cta'), label: 'Mergi', href }])[0]).toMatchObject({ href })
    }
  })

  it('rejects script, protocol-relative and plain http links', () => {
    for (const href of ['javascript:alert(1)', '//evil.example', 'http://example.org']) {
      expect(() => parseProjectBlocks([{ ...emptyBlock('cta'), label: 'Mergi', href }])).toThrow(/Blocul 1 \(Buton de acțiune\): Linkul/)
    }
  })

  it('only accepts images stored on this site', () => {
    const person = (image: string) => [{ ...emptyBlock('people'), people: [{ name: 'Ana', role: 'Coordonator', image }] }]
    expect(parseProjectBlocks(person('/api/project-images/0123456789abcdef01234567'))).toHaveLength(1)
    expect(() => parseProjectBlocks(person('https://example.org/a.jpg'))).toThrow(/Imaginea/)
  })

  it('rejects unknown block types, oversize text and too many blocks', () => {
    expect(() => parseProjectBlocks([{ type: 'html', id: 'x', title: '' }])).toThrow()
    expect(() => parseProjectBlocks([{ ...emptyBlock('text'), body: 'a'.repeat(8001) }])).toThrow(/cel mult 8000/)
    expect(() => parseProjectBlocks(Array.from({ length: MAX_BLOCKS + 1 }, () => emptyBlock('text')))).toThrow(/cel mult 30/)
  })

  it('reports unreadable JSON in Romanian', () => {
    expect(() => parseProjectBlocks('{nope')).toThrow(/nu a putut fi citit/)
  })
})

describe('template examples', () => {
  it('exist for every template and pass the same validation as a saved page', () => {
    for (const template of projectTemplates) {
      const example = templateExamples[template.id]
      expect(example, template.id).toBeDefined()
      const blocks = parseProjectBlocks(JSON.stringify(example.blocks()))
      // Every section of an example is filled, so the preview shows the whole page.
      expect(blocks.filter(block => block.type === 'partners' || blockHasContent(block))).toHaveLength(blocks.length)
      expect(example.coverImage).toMatch(/^\/project-stories\//)
      expect(example.title.length).toBeLessThanOrEqual(160)
      expect(example.summary.length).toBeLessThanOrEqual(400)
    }
  })

  it('use the same sections as their template', () => {
    for (const template of projectTemplates) {
      expect(templateExamples[template.id].blocks().map(block => block.type), template.id).toEqual(template.build().map(block => block.type))
    }
  })
})

describe('blockHasContent', () => {
  it('hides blocks that are still empty', () => {
    expect(projectTemplates[0].build().filter(blockHasContent).map(block => block.type)).toEqual(['cta'])
    expect(blockHasContent({ ...(emptyBlock('cta') as BlockOf<'cta'>), label: 'Bilet', href: '' })).toBe(false)
    expect(blockHasContent(emptyBlock('partners'))).toBe(true)
  })
})

describe('parseEditionInput', () => {
  const form = (values: Record<string, string>) => {
    const data = new FormData()
    for (const [key, value] of Object.entries(values)) data.set(key, value)
    return data
  }
  const now = new Date(Date.UTC(2027, 0, 10))

  it('does nothing when the fields are empty', () => {
    expect(parseEditionInput(form({ editionStatus: 'upcoming' }), 'Bal', now)).toEqual({ action: 'none' })
  })

  it('names the edition after the project and the start year', () => {
    expect(parseEditionInput(form({ editionStart: '2027-03-14', editionEnd: '2027-03-16' }), 'Balul Bobocilor', now)).toEqual({
      action: 'save', id: null, title: 'Balul Bobocilor 2027', year: 2027,
      startDate: new Date(Date.UTC(2027, 2, 14)), endDate: new Date(Date.UTC(2027, 2, 16)), status: 'upcoming',
    })
  })

  it('does not repeat a year the project title already has', () => {
    expect(parseEditionInput(form({ editionStart: '2027-03-14' }), 'Seara de simulare 2027', now)).toMatchObject({ title: 'Seara de simulare 2027' })
  })

  it('keeps an existing edition id and status', () => {
    const result = parseEditionInput(form({ editionId: '0123456789abcdef01234567', editionTitle: 'Ediția a V-a', editionStatus: 'archived' }), 'Cort', now)
    expect(result).toMatchObject({ action: 'save', id: '0123456789abcdef01234567', title: 'Ediția a V-a', year: 2027, startDate: null, status: 'archived' })
  })

  it('rejects impossible dates, reversed ranges and bad ids', () => {
    expect(() => parseEditionInput(form({ editionStart: '2027-02-30' }), 'X', now)).toThrow(/nu este o dată validă/)
    expect(() => parseEditionInput(form({ editionStart: '2027-03-16', editionEnd: '2027-03-14' }), 'X', now)).toThrow(/înainte să înceapă/)
    expect(() => parseEditionInput(form({ editionEnd: '2027-03-14' }), 'X', now)).toThrow(/data de început/)
    expect(() => parseEditionInput(form({ editionId: 'nope', editionTitle: 'X' }), 'X', now)).toThrow(/negăsită/)
    expect(() => parseEditionInput(form({ editionTitle: 'X', editionStatus: 'done' }), 'X', now)).toThrow(/Starea/)
  })

  it('formats dates for the date input', () => {
    expect(toDateInput(new Date(Date.UTC(2027, 2, 14)))).toBe('2027-03-14')
    expect(toDateInput(undefined)).toBe('')
  })
})
