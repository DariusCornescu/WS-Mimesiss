import { z } from 'zod'

/**
 * Content blocks for project pages built from the admin.
 *
 * A project page is the cover, the summary and then an ordered list of these
 * blocks. Every block is plain data so the same renderer serves the public
 * page and the admin preview. Structure and lengths are validated here, on the
 * server, before a project is saved; empty fields are allowed so a template can
 * be saved half filled, and the renderer simply skips what is still empty.
 */

export const MAX_BLOCKS = 30

/** Same rule as the cover image: an uploaded or existing file on this site. */
const localImage = z.string().trim().max(500).refine(value => value === '' || /^\/(?!\/)[a-zA-Z0-9/_.,%() -]+$/.test(value), 'Imaginea trebuie să fie încărcată sau să aibă o cale locală validă.')
/** A page of this site (/payment, /contact) or an https address. */
const linkTarget = z.string().trim().max(500).refine(value => value === '' || /^\/(?!\/)[\w\-./?=&#%]*$/.test(value) || /^https:\/\/[^\s<>"']+$/.test(value), 'Linkul trebuie să fie o pagină a site-ului (ex. /payment) sau o adresă https://.')
const text = (max: number) => z.string().trim().max(max, `Folosește cel mult ${max} de caractere.`)
const id = z.string().regex(/^[a-z0-9-]{1,40}$/)
const title = text(120).default('')

const textBlock = z.object({ type: z.literal('text'), id, title, body: text(8000) })
const factsBlock = z.object({ type: z.literal('facts'), id, title, items: z.array(z.object({ label: text(40), value: text(160) })).max(8) })
const highlightsBlock = z.object({ type: z.literal('highlights'), id, title, items: z.array(z.object({ title: text(80), body: text(400) })).max(4) })
const scheduleBlock = z.object({
  type: z.literal('schedule'), id, title,
  days: z.array(z.object({ label: text(60), rows: z.array(z.object({ time: text(20), title: text(120), note: text(200).default('') })).max(20) })).max(7),
})
const peopleBlock = z.object({ type: z.literal('people'), id, title, people: z.array(z.object({ name: text(80), role: text(80), image: localImage.default('') })).max(16) })
const galleryBlock = z.object({ type: z.literal('gallery'), id, title, albumId: z.string().regex(/^([a-f\d]{24}|archive)?$/i).default(''), photos: z.array(z.object({ url: localImage, alt: text(160).default('') })).max(24) })
const ctaBlock = z.object({ type: z.literal('cta'), id, title, body: text(400).default(''), label: text(40), href: linkTarget })
const faqBlock = z.object({ type: z.literal('faq'), id, title, items: z.array(z.object({ question: text(200), answer: text(1500) })).max(15) })
const partnersBlock = z.object({ type: z.literal('partners'), id, title })

export const projectBlockSchema = z.discriminatedUnion('type', [textBlock, factsBlock, highlightsBlock, scheduleBlock, peopleBlock, galleryBlock, ctaBlock, faqBlock, partnersBlock])
export const projectBlocksSchema = z.array(projectBlockSchema).max(MAX_BLOCKS, `O pagină poate avea cel mult ${MAX_BLOCKS} de blocuri.`)

export type ProjectBlock = z.infer<typeof projectBlockSchema>
export type ProjectBlockType = ProjectBlock['type']
export type BlockOf<T extends ProjectBlockType> = Extract<ProjectBlock, { type: T }>

/** Parses the editor's JSON field; throws a readable Romanian message on bad input. */
export function parseProjectBlocks(raw: unknown): ProjectBlock[] {
  if (raw === null || raw === undefined || raw === '') return []
  let value: unknown = raw
  if (typeof raw === 'string') {
    if (raw.length > 200_000) throw new Error('Conținutul paginii este prea mare.')
    try { value = JSON.parse(raw) } catch { throw new Error('Conținutul paginii nu a putut fi citit. Reîncarcă pagina.') }
  }
  const result = projectBlocksSchema.safeParse(value)
  if (!result.success) {
    const issue = result.error.issues[0]
    const index = typeof issue?.path[0] === 'number' ? issue.path[0] + 1 : null
    const label = index && Array.isArray(value) ? blockLabels[(value[index - 1] as { type?: ProjectBlockType })?.type as ProjectBlockType] : null
    throw new Error(`${label ? `Blocul ${index} (${label}): ` : ''}${issue?.message && !issue.message.startsWith('Invalid') ? issue.message : 'date invalide.'}`)
  }
  return result.data
}

export const blockLabels: Record<ProjectBlockType, string> = {
  text: 'Text',
  facts: 'Informații cheie',
  highlights: 'Puncte forte',
  schedule: 'Program',
  people: 'Oameni',
  gallery: 'Galerie',
  cta: 'Buton de acțiune',
  faq: 'Întrebări frecvente',
  partners: 'Parteneri',
}

export const blockDescriptions: Record<ProjectBlockType, string> = {
  text: 'Un titlu și câteva paragrafe.',
  facts: 'Dată, loc, preț, cui se adresează.',
  highlights: 'Două până la patru carduri scurte.',
  schedule: 'Zile, fiecare cu ore și activități.',
  people: 'Organizatori sau invitați, cu poză.',
  gallery: 'Un album existent sau poze alese.',
  cta: 'Un îndemn cu un buton.',
  faq: 'Întrebări cu răspunsuri care se deschid.',
  partners: 'Logo-urile partenerilor publicați.',
}

let counter = 0
/** Stable enough for React keys and URL fragments; never used as a database key. */
export function newBlockId(type: ProjectBlockType) {
  counter = (counter + 1) % 10_000
  return `${type}-${Date.now().toString(36)}-${counter.toString(36)}`.slice(0, 40)
}

export function emptyBlock(type: ProjectBlockType): ProjectBlock {
  const base = { id: newBlockId(type), title: '' }
  switch (type) {
    case 'text': return { ...base, type, body: '' }
    case 'facts': return { ...base, type, items: [{ label: '', value: '' }] }
    case 'highlights': return { ...base, type, items: [{ title: '', body: '' }, { title: '', body: '' }] }
    case 'schedule': return { ...base, type, days: [{ label: '', rows: [{ time: '', title: '', note: '' }] }] }
    case 'people': return { ...base, type, people: [{ name: '', role: '', image: '' }] }
    case 'gallery': return { ...base, type, albumId: '', photos: [] }
    case 'cta': return { ...base, type, body: '', label: '', href: '' }
    case 'faq': return { ...base, type, items: [{ question: '', answer: '' }] }
    case 'partners': return { ...base, type, title: 'Partenerii noștri' }
  }
}

export type ProjectTemplateId = 'ticketed-event' | 'recurring' | 'announcement' | 'event-recap' | 'member-story' | 'open-call'

export type ProjectTemplate = {
  id: ProjectTemplateId
  name: string
  description: string
  kind: 'standard' | 'announcement'
  /** Label above the title on cards; empty keeps the default for the kind. */
  kicker: string
  build: () => ProjectBlock[]
}

const withTitle = <T extends ProjectBlock>(block: T, title: string): T => ({ ...block, title })

export const projectTemplates: ProjectTemplate[] = [
  {
    id: 'ticketed-event',
    name: 'Eveniment cu bilete',
    description: 'Pentru o conferință, un curs sau o seară cu înscriere și bilete.',
    kind: 'standard',
    kicker: 'Eveniment',
    build: () => [
      { ...withTitle(emptyBlock('facts'), 'Pe scurt'), items: [{ label: 'Când', value: '' }, { label: 'Unde', value: '' }, { label: 'Pentru cine', value: '' }, { label: 'Preț', value: '' }] } as BlockOf<'facts'>,
      withTitle(emptyBlock('text'), 'Despre eveniment'),
      withTitle(emptyBlock('highlights'), 'Ce te așteaptă'),
      withTitle(emptyBlock('schedule'), 'Program'),
      withTitle(emptyBlock('people'), 'Invitați și organizatori'),
      { ...withTitle(emptyBlock('cta'), 'Rezervă-ți locul'), label: 'Cumpără bilet', href: '/payment' } as BlockOf<'cta'>,
      withTitle(emptyBlock('faq'), 'Întrebări frecvente'),
    ],
  },
  {
    id: 'recurring',
    name: 'Proiect recurent',
    description: 'Pentru un proiect care revine în fiecare an, ca Balul sau Cortul.',
    kind: 'standard',
    kicker: '',
    build: () => [
      withTitle(emptyBlock('text'), 'Despre proiect'),
      withTitle(emptyBlock('highlights'), 'De ce contează'),
      withTitle(emptyBlock('gallery'), 'Din edițiile trecute'),
      withTitle(emptyBlock('people'), 'Echipa'),
      { ...withTitle(emptyBlock('cta'), 'Vrei să te implici?'), label: 'Scrie-ne', href: '/despre#implica-te' } as BlockOf<'cta'>,
    ],
  },
  {
    id: 'announcement',
    name: 'Anunț',
    description: 'Un mesaj scurt, cu un buton opțional.',
    kind: 'announcement',
    kicker: '',
    build: () => [
      emptyBlock('text'),
      emptyBlock('cta'),
    ],
  },
  {
    id: 'event-recap',
    name: 'Recapitulare după eveniment',
    description: 'Povestea unei ediții încheiate: cifre, momente, poze și mulțumiri.',
    kind: 'standard',
    kicker: 'Recapitulare',
    build: () => [
      { ...withTitle(emptyBlock('facts'), 'În cifre'), items: [{ label: 'Participanți', value: '' }, { label: 'Ateliere', value: '' }, { label: 'Voluntari', value: '' }] } as BlockOf<'facts'>,
      withTitle(emptyBlock('text'), 'Cum a fost'),
      { ...withTitle(emptyBlock('highlights'), 'Momentele ediției'), items: [{ title: '', body: '' }, { title: '', body: '' }, { title: '', body: '' }] } as BlockOf<'highlights'>,
      withTitle(emptyBlock('gallery'), 'Galerie'),
      withTitle(emptyBlock('people'), 'Mulțumim'),
      emptyBlock('partners'),
      { ...withTitle(emptyBlock('cta'), 'Ne vedem la ediția următoare'), label: 'Toate proiectele', href: '/proiecte' } as BlockOf<'cta'>,
    ],
  },
  {
    id: 'member-story',
    name: 'Poveste de membru',
    description: 'Un interviu sau o poveste despre un voluntar, un absolvent sau un invitat.',
    kind: 'announcement',
    kicker: 'Povești ASMM',
    build: () => [
      withTitle(emptyBlock('people'), ''),
      withTitle(emptyBlock('text'), 'Cum a început'),
      withTitle(emptyBlock('faq'), 'Pe scurt, în întrebări'),
      withTitle(emptyBlock('text'), 'Ce le-ar spune colegilor'),
      { ...withTitle(emptyBlock('cta'), 'Vrei să fii următoarea poveste?'), label: 'Implică-te', href: '/despre#implica-te' } as BlockOf<'cta'>,
    ],
  },
  {
    id: 'open-call',
    name: 'Apel deschis',
    description: 'Concurs, recrutare sau înscrieri cu termen: cine, cum și până când.',
    kind: 'announcement',
    kicker: 'Înscrieri deschise',
    build: () => [
      { ...withTitle(emptyBlock('facts'), 'Pe scurt'), items: [{ label: 'Termen', value: '' }, { label: 'Cine poate participa', value: '' }, { label: 'Ce primești', value: '' }] } as BlockOf<'facts'>,
      withTitle(emptyBlock('text'), 'Despre'),
      { ...withTitle(emptyBlock('highlights'), 'Cum participi'), items: [{ title: '', body: '' }, { title: '', body: '' }, { title: '', body: '' }] } as BlockOf<'highlights'>,
      withTitle(emptyBlock('faq'), 'Întrebări frecvente'),
      { ...withTitle(emptyBlock('cta'), 'Înscrie-te'), label: 'Trimite înscrierea', href: '' } as BlockOf<'cta'>,
    ],
  },
]

/** True when a block has something a visitor would see. */
export function blockHasContent(block: ProjectBlock): boolean {
  switch (block.type) {
    case 'text': return Boolean(block.body)
    case 'facts': return block.items.some(item => item.label && item.value)
    case 'highlights': return block.items.some(item => item.title || item.body)
    case 'schedule': return block.days.some(day => day.rows.some(row => row.title))
    case 'people': return block.people.some(person => person.name)
    case 'gallery': return Boolean(block.albumId) || block.photos.some(photo => photo.url)
    case 'cta': return Boolean(block.label && block.href)
    case 'faq': return block.items.some(item => item.question && item.answer)
    case 'partners': return true
  }
}
