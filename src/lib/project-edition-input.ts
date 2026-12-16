/**
 * The "next edition" fields of the project editor.
 *
 * An edition with status upcoming or active and a future (or missing) end date
 * is what puts a project in "Ce urmează" on the homepage, so the admin can
 * announce an event without a script. Dates come from `<input type="date">`
 * as YYYY-MM-DD and are stored as UTC midnight, like the existing editions.
 */

export type EditionStatus = 'upcoming' | 'active' | 'archived'

export type EditionFields = {
  id: string
  title: string
  startDate: string
  endDate: string
  status: EditionStatus
}

export type EditionInput =
  | { action: 'none' }
  | { action: 'save'; id: string | null; title: string; year: number; startDate: Date | null; endDate: Date | null; status: EditionStatus }

export const emptyEdition: EditionFields = { id: '', title: '', startDate: '', endDate: '', status: 'upcoming' }

const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/

function parseDate(value: string, label: string): Date | null {
  if (!value) return null
  const match = datePattern.exec(value)
  const date = match ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) : null
  if (!match || !date || date.getUTCDate() !== Number(match[3]) || date.getUTCMonth() !== Number(match[2]) - 1) throw new Error(`${label} nu este o dată validă.`)
  return date
}

/** Reads the edition fields; `projectTitle` names the edition when the title is left empty. */
export function parseEditionInput(formData: FormData, projectTitle: string, now = new Date()): EditionInput {
  const read = (key: string, max: number) => {
    const value = formData.get(key)
    if (value !== null && typeof value !== 'string') throw new Error('Date invalide')
    const result = value?.trim() || ''
    if (result.length > max) throw new Error('Câmpurile ediției sunt prea lungi.')
    return result
  }
  const id = read('editionId', 24)
  const title = read('editionTitle', 160)
  const start = read('editionStart', 10)
  const end = read('editionEnd', 10)
  const status = read('editionStatus', 10) || 'upcoming'

  if (id && !/^[a-f\d]{24}$/i.test(id)) throw new Error('Ediție negăsită.')
  if (!['upcoming', 'active', 'archived'].includes(status)) throw new Error('Starea ediției este invalidă.')
  // Nothing typed and no edition yet: the project simply has no announced edition.
  if (!id && !title && !start && !end) return { action: 'none' }

  const startDate = parseDate(start, 'Data de început')
  const endDate = parseDate(end, 'Data de sfârșit')
  if (startDate && endDate && endDate < startDate) throw new Error('Ediția nu se poate termina înainte să înceapă.')
  if (!startDate && endDate) throw new Error('Completează și data de început a ediției.')

  const year = (startDate ?? now).getUTCFullYear()
  return {
    action: 'save',
    id: id || null,
    // „Balul Bobocilor 2027”, but not „Seara 2027 2027” when the project already names its year.
    title: title || (projectTitle.includes(String(year)) ? projectTitle : `${projectTitle} ${year}`),
    year,
    startDate,
    endDate,
    status: status as EditionStatus,
  }
}

/** Date → value for `<input type="date">`. */
export function toDateInput(date?: Date | string | null): string {
  if (!date) return ''
  const value = typeof date === 'string' ? new Date(date) : date
  return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10)
}
