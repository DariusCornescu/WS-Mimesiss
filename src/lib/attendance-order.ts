import { formatBucharestLocal } from '@/lib/bucharest-time'

export interface Scheduled {
  date?: Date | string | null
  /** Free text set by organisers, usually "10:00 - 12:00". */
  time?: string | null
}

export interface Ordered<T> {
  item: T
  /** Takes place today, Romanian time. */
  today: boolean
  /** Today, and the current time falls inside its "HH:MM - HH:MM" slot. */
  live: boolean
}

const SLOT = /(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})/

function minutes(hours: string, mins: string) {
  return Number(hours) * 60 + Number(mins)
}

/**
 * Orders a participant's workshops for the moderator at the door: the one
 * running now, then the rest of today, then upcoming days, then past ones
 * (most recent first), then undated.
 */
export function orderForAttendance<T extends Scheduled>(items: T[], now: Date): Ordered<T>[] {
  const nowLocal = formatBucharestLocal(now)
  const todayKey = nowLocal.slice(0, 10)
  const nowMinutes = minutes(nowLocal.slice(11, 13), nowLocal.slice(14, 16))
  const rows = items.map(item => {
    const day = formatBucharestLocal(item.date ?? null).slice(0, 10)
    const today = day !== '' && day === todayKey
    const slot = item.time ? SLOT.exec(item.time) : null
    const live = today && slot !== null
      && nowMinutes >= minutes(slot[1], slot[2]) && nowMinutes < minutes(slot[3], slot[4])
    const rank = day === '' ? 4 : live ? 0 : today ? 1 : day > todayKey ? 2 : 3
    const at = item.date ? new Date(item.date).getTime() : 0
    return { item, today, live, rank, at }
  })
  rows.sort((a, b) => a.rank - b.rank || (a.rank === 3 ? b.at - a.at : a.at - b.at))
  return rows.map(({ item, today, live }) => ({ item, today, live }))
}
