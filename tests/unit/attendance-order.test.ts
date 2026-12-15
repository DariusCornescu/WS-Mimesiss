import { describe, expect, it } from 'vitest'
import { orderForAttendance } from '@/lib/attendance-order'

// 4 December 2026, 11:30 in Bucharest (UTC+2).
const now = new Date('2026-12-04T09:30:00Z')

describe('orderForAttendance', () => {
  it('puts the workshop running now first, then today, upcoming, past and undated', () => {
    const items = [
      { id: 'undated', date: null, time: null },
      { id: 'past-old', date: '2026-11-20T08:00:00Z', time: '10:00 - 12:00' },
      { id: 'tomorrow', date: '2026-12-05T08:00:00Z', time: '10:00 - 12:00' },
      { id: 'later-today', date: '2026-12-04T08:00:00Z', time: '14:00 - 16:00' },
      { id: 'past-recent', date: '2026-12-03T08:00:00Z', time: '10:00 - 12:00' },
      { id: 'now', date: '2026-12-04T08:00:00Z', time: '11:00–12:30' },
    ]
    const ordered = orderForAttendance(items, now)
    expect(ordered.map(row => row.item.id)).toEqual(['now', 'later-today', 'tomorrow', 'past-recent', 'past-old', 'undated'])
    expect(ordered[0]).toMatchObject({ live: true, today: true })
    expect(ordered[1]).toMatchObject({ live: false, today: true })
    expect(ordered[2]).toMatchObject({ live: false, today: false })
  })

  it('treats a free-text time it cannot read as today but not live', () => {
    const [row] = orderForAttendance([{ date: '2026-12-04T08:00:00Z', time: 'dimineața' }], now)
    expect(row).toMatchObject({ today: true, live: false })
  })
})
