import { NextRequest, NextResponse } from 'next/server'
import { requireRole, toAuthResponse } from '@/lib/auth'
import connectDB from '@/lib/mongodb'
import { Registration, User } from '@/models'
import type { IUser } from '@/models'
import { limitRequests, requestErrorResponse } from '@/lib/request-security'

const MAX_RESULTS = 10

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Staff lookup for attendees who show a personal QR (/qr/<clerkId>) instead
 * of a ticket: finds registered participants by name or email so the door
 * can still open their attendance page when the code cannot be scanned.
 * Only people with at least one registration are returned, with the fields
 * needed to tell them apart.
 */
export async function GET(req: NextRequest) {
  try {
    const staff = await requireRole('admin', 'moderator')
    const subject = staff.clerkId || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'staff'
    await limitRequests(subject, 'attendee-lookup', 120, 60)

    const query = (req.nextUrl.searchParams.get('q') ?? '').trim().replace(/\s+/g, ' ')
    if (query.length < 3 || query.length > 100) {
      return NextResponse.json({ error: 'Introduceți cel puțin 3 caractere din nume sau email.' }, { status: 400 })
    }

    await connectDB()

    // Every word has to match the first name, last name or email, so
    // "ana pop" finds "Ana Popescu".
    const words = query.split(' ').slice(0, 4)
    const filter = {
      $and: words.map(word => {
        const pattern = new RegExp(escapeRegex(word), 'i')
        return { $or: [{ firstName: pattern }, { lastName: pattern }, { email: pattern }] }
      }),
    }

    // Restricting to registered people in the query itself keeps unregistered
    // accounts from crowding them out of the result limit.
    const registeredIds = (await Registration.distinct('userId')).map(String)
    const results = (await User.find({ ...filter, clerkId: { $in: registeredIds } })
      .select('clerkId firstName lastName email')
      .limit(MAX_RESULTS)
      .lean() as unknown as Array<Pick<IUser, 'clerkId' | 'firstName' | 'lastName' | 'email'>>)
      .map(user => ({
        id: user.clerkId,
        name: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email || user.clerkId,
        email: user.email ?? null,
      }))

    return NextResponse.json({ results })
  } catch (error) {
    const authResponse = toAuthResponse(error)
    if (authResponse) return authResponse
    const rateResponse = requestErrorResponse(error)
    if (rateResponse) return rateResponse

    console.error('Error looking up attendee:', error)
    return NextResponse.json({ error: 'Eroare la căutarea participantului' }, { status: 500 })
  }
}
