'use server'

import { currentUser } from '@clerk/nextjs/server'
import { syncUserWithDatabase } from '@/lib/auth'
import { limitRequests, RequestError } from '@/lib/request-security'
import { revalidatePath } from 'next/cache'
import { Workshop, Registration } from '@/models'
import connectDB from '@/lib/mongodb'
import { getUncachedAppSettings } from '@/lib/settings'
import type { Workshop as WorkshopType, Registrations } from '@/types/models'
import { cancelUserRegistration, registerUserForWorkshop } from '@/lib/registration'
import { getActiveEdition } from '@/lib/editions'
import { parseWith, registrationInput } from '@/lib/validation'

type ActionResult = {
  success: boolean
  error?: string
  /** Lets the button show a purchase link instead of only a toast. */
  code?: 'ticket_required' | 'user_limit'
}

export async function registerForWorkshop(formData: FormData): Promise<ActionResult> {
  const clerkUser = await currentUser()

  if (!clerkUser) {
    return { success: false, error: 'Autentifică-te pentru a continua.' }
  }

  await syncUserWithDatabase(clerkUser)

  const parsed = parseWith(registrationInput, {
    workshopId: formData.get('workshopId'),
    action: formData.get('action'),
  })

  if (!parsed.ok) {
    return { success: false, error: parsed.error }
  }

  const { workshopId, action } = parsed.data

  await connectDB()

  try {
    await limitRequests(clerkUser.id, 'workshop-registration', 20)
    const appSettings = await getUncachedAppSettings()

    if (!appSettings.globalRegistrationEnabled) {
      return { success: false, error: 'Înregistrările sunt închise în acest moment.' }
    }

    const activeEdition = await getActiveEdition()

    if (action === 'register') {
      if (!appSettings.workshopVisibleToPublic) {
        return { success: false, error: 'Atelierele nu sunt publicate momentan.' }
      }

      const result = await registerUserForWorkshop({
        userId: clerkUser.id,
        activeEditionId: activeEdition?._id ?? null,
        workshopId,
        requireTicket: true,
        registrationStartTime: appSettings.registrationStartTime ? new Date(appSettings.registrationStartTime) : null,
        registrationDeadline: appSettings.registrationDeadline
          ? new Date(appSettings.registrationDeadline)
          : null,
      })

      if (!result.ok) {
        const code = result.code === 'ticket_required' || result.code === 'user_limit' ? result.code : undefined
        return { success: false, error: result.message, code }
      }
    } else if (action === 'cancel') {
      if (!appSettings.allowCancelRegistration) {
        return { success: false, error: 'Anularea înscrierilor nu este permisă.' }
      }

      const result = await cancelUserRegistration({
        userId: clerkUser.id,
        workshopId,
        activeEditionId: activeEdition?._id ?? null,
        registrationDeadline: appSettings.registrationDeadline ? new Date(appSettings.registrationDeadline) : null,
      })
      if (!result.ok) return { success: false, error: result.message }
    }

    // Only revalidate on success
    revalidatePath('/congres/workshops')
    revalidatePath('/dashboard')
    revalidatePath('/dashboard/registrations')

    return { success: true }

  } catch (error) {
    if (error instanceof RequestError) return { success: false, error: error.message }
    console.error('Registration action error:', error)
    return {
      success: false,
      error: 'A apărut o eroare. Te rugăm încearcă din nou.'
    }
  }
}

interface registrationsWithWorkshops extends Registrations {
  workshop: WorkshopType & { editionId?: string | null };
  attendance: {
    confirmed: boolean;
    confirmedAt?: Date | string;
    confirmedBy?: string;
  };
}

export async function getMyRegistrations(): Promise<registrationsWithWorkshops[]> {
  const clerkUser = await currentUser()

  if (!clerkUser) {
    return []
  }

  const userId = clerkUser.id

  await connectDB()

  // Errors propagate to the dashboard error boundary: swallowing them made a
  // registered user see "no registrations" and register again.
  // Optimized: Use aggregation with $lookup to join in one query
  const registrationsWithWorkshops = await Registration.aggregate([
      {
        $match: { userId }
      },
      {
        // Convert workshopId string to ObjectId for the lookup
        $addFields: {
          // $convert rather than $toObjectId: one malformed id must not
          // abort the whole pipeline.
          workshopObjectId: { $convert: { input: '$workshopId', to: 'objectId', onError: null, onNull: null } }
        }
      },
      {
        $lookup: {
          from: 'workshops',
          localField: 'workshopObjectId',
          foreignField: '_id',
          as: 'workshop'
        }
      },
      {
        $unwind: '$workshop'
      },
      {
        $project: {
          _id: { $toString: '$_id' },
          userId: 1,
          workshopId: { $toString: '$workshopId' },
          'workshop._id': { $toString: '$workshop._id' },
          'workshop.id': { $toString: '$workshop._id' },
          'workshop.title': 1,
          'workshop.description': 1,
          'workshop.date': 1,
          'workshop.time': 1,
          'workshop.location': 1,
          'workshop.maxParticipants': 1,
          'workshop.currentParticipants': 1,
          'workshop.instructor': 1,
          'workshop.status': 1,
          'workshop.wsType': 1,
          'workshop.url': 1,
          'workshop.editionId': { $toString: '$workshop.editionId' },
          'workshop.createdAt': 1,
          'workshop.updatedAt': 1,
          attendance: {
            confirmed: { $ifNull: ['$attendance.confirmed', false] },
            confirmedAt: '$attendance.confirmedAt',
            confirmedBy: '$attendance.confirmedBy'
          }
        }
      }
    ])

  return registrationsWithWorkshops as registrationsWithWorkshops[]
}

export async function getWorkshopById(workshopId: string): Promise<WorkshopType | null> {
  // Validate ObjectId format before making database query
  if (!workshopId || workshopId.length !== 24 || !/^[0-9a-fA-F]{24}$/.test(workshopId)) {
    console.log('Invalid ObjectId format:', workshopId)
    return null
  }

  await connectDB()

  try {
    const workshop = await Workshop.findById(workshopId).lean()
    return workshop as WorkshopType | null
  } catch (error) {
    console.error('Error fetching workshop by ID:', error)
    return null
  }
}

export async function getIsRegisteredForWorkshop( workshopId: string): Promise<boolean> {


  const clerkUser = await currentUser()

  if (!clerkUser) {
    return false
  }

  await connectDB()

  try {
    const registration = await Registration.findOne({ userId: clerkUser.id, workshopId }).lean()
    return registration !== null
  } catch (error) {
    console.error('Error checking workshop registration:', error)
    return false
  }
}

/** The viewer's registrations among `workshopIds`, in one auth lookup and one query. */
export async function getMyRegisteredWorkshopIds(workshopIds: string[]): Promise<Set<string>> {
  const clerkUser = await currentUser()
  if (!clerkUser || workshopIds.length === 0) return new Set()
  await connectDB()
  const registrations = await Registration.find({ userId: clerkUser.id, workshopId: { $in: workshopIds } })
    .select('workshopId').lean<{ workshopId: string }[]>()
  return new Set(registrations.map(registration => registration.workshopId))
}

/** Throws on a database error so the route shows an error state, not an empty list. */
export async function getAllWorkshops(): Promise<WorkshopType[]> {
  await connectDB()

  const activeEdition = await getActiveEdition()

  // No active edition = between editions: the public listing is empty
  // by design (WorkshopList renders its empty state).
  if (!activeEdition) {
    return []
  }

  // Use lean() for better performance and select only needed fields
  const workshops = await Workshop
    .find({ status: 'active', editionId: activeEdition._id })
    .select('title description date time location maxParticipants currentParticipants instructor status wsType url createdAt updatedAt')
    .sort({ date: 1 })
    .lean()
    
  // Convert MongoDB _id to string
  return workshops.map(w => ({
    ...w,
    _id: w._id?.toString(),
    id: w._id?.toString(),
  })) as unknown as WorkshopType[]
}
