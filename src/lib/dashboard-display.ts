/**
 * Pure helpers for the participant dashboard: labels for stored enums and the
 * state a registration is shown in. Kept free of React and Mongo so they can be
 * unit tested.
 */

const USER_TYPE_LABELS: Record<string, string> = {
  student: 'Student',
  elev: 'Elev',
  rezident: 'Rezident',
}

/** 'student' → 'Student'; null when the category is missing or unknown. */
export function userTypeLabel(userType: string | null | undefined): string | null {
  return (userType && USER_TYPE_LABELS[userType]) || null
}

export function roleLabel(role: string | null | undefined): string {
  if (role === 'admin') return 'Administrator'
  if (role === 'moderator') return 'Moderator'
  return 'Utilizator'
}

export type RegistrationState = 'confirmed' | 'cancelled' | 'upcoming' | 'missed'

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * How a registration is presented. Attendance can only be missed once the
 * workshop's day is over; before that it is simply still to be confirmed.
 */
export function registrationState(
  registration: {
    attendance?: { confirmed?: boolean | null } | null
    workshop: { status?: string | null; date?: Date | string | null }
  },
  now: Date = new Date(),
): RegistrationState {
  if (registration.attendance?.confirmed) return 'confirmed'
  if (registration.workshop.status === 'cancelled') return 'cancelled'
  const time = registration.workshop.date ? new Date(registration.workshop.date).getTime() : NaN
  if (Number.isNaN(time)) return 'upcoming'
  return time + DAY_MS < now.getTime() ? 'missed' : 'upcoming'
}

/** Soonest first; registrations without a date go last. Does not mutate. */
export function sortByWorkshopDate<T extends { workshop: { date?: Date | string | null; time?: string | null } }>(
  registrations: T[],
): T[] {
  const key = (registration: T) => {
    const time = registration.workshop.date ? new Date(registration.workshop.date).getTime() : NaN
    return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time
  }
  return [...registrations].sort((a, b) =>
    key(a) - key(b) || (a.workshop.time ?? '').localeCompare(b.workshop.time ?? ''),
  )
}
