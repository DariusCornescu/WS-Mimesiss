import { formatBucharestLocal } from '@/lib/bucharest-time'

export type TicketStatus = 'active' | 'used' | 'cancelled'

/** What the door needs to know at a glance: let in, already used, or not valid. */
export type TicketTone = 'success' | 'warning' | 'destructive'

export function ticketTone(status: TicketStatus, remaining: number): TicketTone {
  if (status === 'cancelled') return 'destructive'
  return remaining > 0 ? 'success' : 'warning'
}

export const TONE_LABEL: Record<TicketTone, string> = {
  success: 'Bilet valid',
  warning: 'Deja folosit',
  destructive: 'Bilet anulat',
}

/** Static class names per tone so Tailwind can see every one of them. */
export const TONE_CLASSES: Record<TicketTone, { text: string; strip: string; badge: string; panel: string }> = {
  success: {
    text: 'text-success',
    strip: 'bg-success',
    badge: 'bg-success/15 text-success',
    panel: 'border-success/40 bg-success/10',
  },
  warning: {
    text: 'text-warning',
    strip: 'bg-warning',
    badge: 'bg-warning/15 text-warning',
    panel: 'border-warning/40 bg-warning/10',
  },
  destructive: {
    text: 'text-destructive',
    strip: 'bg-destructive',
    badge: 'bg-destructive/15 text-destructive',
    panel: 'border-destructive/40 bg-destructive/10',
  },
}

/** True when the instant falls on today's date, Romanian time. */
export function isTodayInBucharest(value: Date | string | null | undefined, now: Date = new Date()): boolean {
  const day = formatBucharestLocal(value ?? null).slice(0, 10)
  return day !== '' && day === formatBucharestLocal(now).slice(0, 10)
}

const timeFormat = new Intl.DateTimeFormat('ro-RO', { timeZone: 'Europe/Bucharest', hour: '2-digit', minute: '2-digit' })
const dayFormat = new Intl.DateTimeFormat('ro-RO', { timeZone: 'Europe/Bucharest', day: 'numeric', month: 'short' })

/** "azi la 14:05" or "12 dec. la 14:05", or null when there is no validation. */
export function describeLastValidation(value: Date | string | null | undefined, now: Date = new Date()): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const time = timeFormat.format(date)
  return isTodayInBucharest(date, now) ? `azi la ${time}` : `${dayFormat.format(date)} la ${time}`
}

export function formatTicketNumber(value: number): string {
  return `#${String(value).padStart(4, '0')}`
}
