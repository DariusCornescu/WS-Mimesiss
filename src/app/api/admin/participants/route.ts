import mongoose from 'mongoose'
import { requireRole, toAuthResponse } from '@/lib/auth'
import connectDB from '@/lib/mongodb'
import { IssuedTicket, Registration, User, Workshop } from '@/models'
import { buildParticipantsCsv, type ExportUser } from '@/lib/participants-export'

/** CSV of every holder of a non-cancelled ticket, with contact details. Admin only. */
export async function GET() {
  try {
    await requireRole('admin')
  } catch (error) {
    const authResponse = toAuthResponse(error)
    if (authResponse) return authResponse
    throw error
  }

  await connectDB()

  const tickets = await IssuedTicket.find({ status: { $ne: 'cancelled' } })
    .select('clerkId ticketNumber ticketTitle')
    .lean()
  const holderIds = [...new Set(tickets.map(ticket => ticket.clerkId))]

  const [users, registrations] = await Promise.all([
    User.find({ clerkId: { $in: holderIds } })
      .select('clerkId email firstName lastName phone userType institution studyUnit studyYear city')
      .lean<ExportUser[]>(),
    Registration.find({ userId: { $in: holderIds } }).select('userId workshopId').lean<{ userId: string; workshopId: string }[]>(),
  ])

  const workshopIds = [...new Set(registrations.map(r => r.workshopId))].filter(id => mongoose.isValidObjectId(id))
  const workshops = await Workshop.find({ _id: { $in: workshopIds } })
    .select('title')
    .lean()
  const titles = new Map(workshops.map(workshop => [String(workshop._id), workshop.title]))
  const workshopsByUser = new Map<string, string[]>()
  for (const registration of registrations) {
    const title = titles.get(registration.workshopId)
    if (!title) continue
    workshopsByUser.set(registration.userId, [...(workshopsByUser.get(registration.userId) ?? []), title])
  }

  const csv = buildParticipantsCsv(tickets, users, workshopsByUser)
  const date = new Date().toISOString().slice(0, 10)

  return new Response('﻿' + csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="participanti-bilete-${date}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
