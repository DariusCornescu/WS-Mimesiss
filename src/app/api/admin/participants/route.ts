import { requireRole, toAuthResponse } from '@/lib/auth'
import connectDB from '@/lib/mongodb'
import { IssuedTicket, User } from '@/models'
import { buildParticipantsCsv, type ExportUser } from '@/lib/participants-export'
import { pathProject } from '@/lib/path-project'

/**
 * CSV of everyone holding a non-cancelled PATH ticket, with contact details.
 * Tickets are not linked to a project, so PATH tickets are the ones issued
 * since PATH sales opened; earlier tickets belong to past congress editions.
 * Admin only.
 */
export async function GET() {
  try {
    await requireRole('admin')
  } catch (error) {
    const authResponse = toAuthResponse(error)
    if (authResponse) return authResponse
    throw error
  }

  await connectDB()

  const tickets = await IssuedTicket.find({
    status: { $ne: 'cancelled' },
    createdAt: { $gte: new Date(pathProject.registrationOpensAt) },
  })
    .select('clerkId ticketNumber ticketTitle')
    .lean()
  const holderIds = [...new Set(tickets.map(ticket => ticket.clerkId))]

  const users = await User.find({ clerkId: { $in: holderIds } })
    .select('clerkId email firstName lastName phone userType institution studyUnit studyYear city')
    .lean<ExportUser[]>()

  const csv = buildParticipantsCsv(tickets, users)
  const date = new Date().toISOString().slice(0, 10)

  return new Response('﻿' + csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="participanti-path-${date}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
