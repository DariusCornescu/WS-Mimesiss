import { requireRoleOrRedirect } from '@/lib/auth'
import connectDB from '@/lib/mongodb'
import { IssuedTicket } from '@/models'
import QRScanner from '@/components/QRScanner'
import { formatBucharestLocal, parseBucharestLocal } from '@/lib/bucharest-time'

export const dynamic = 'force-dynamic'

/** Tickets whose latest validation happened today, Romanian time. */
async function validatedToday(): Promise<number | null> {
  try {
    const start = parseBucharestLocal(`${formatBucharestLocal(new Date()).slice(0, 10)}T00:00`)
    if (!start) return null
    await connectDB()
    return await IssuedTicket.countDocuments({ usedAt: { $gte: start } })
  } catch (error) {
    // The counter is a convenience; the scanner must open without it.
    console.error('Error counting validated tickets:', error)
    return null
  }
}

export default async function ScannerPage() {
  await requireRoleOrRedirect('admin', 'moderator')

  return <QRScanner todayCount={await validatedToday()} />
}
