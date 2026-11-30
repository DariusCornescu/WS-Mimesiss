import connectDB from '@/lib/mongodb'
import { Registration, RegistrationLog, User, Workshop } from '@/models'
import { pathDayLabel, pathTimeRange, pathWorkshops } from '@/lib/path-project'
import type { RosterLogRow, RosterPerson, RosterWorkshop } from '@/lib/path-roster'

const PERSON_FIELDS = 'clerkId email firstName lastName phone userType institution studyUnit studyYear city'

interface WorkshopDoc { _id: unknown; pathSlug: string; maxParticipants: number }
interface RegistrationDoc { userId: string; workshopId: string; createdAt?: Date }

/** Every PATH workshop in programme order with the people who chose it, first come first. */
export async function getPathRoster(): Promise<RosterWorkshop[]> {
  await connectDB()
  const docs = await Workshop.find({ pathSlug: { $in: pathWorkshops.map(workshop => workshop.slug) } })
    .select('pathSlug maxParticipants')
    .lean() as unknown as WorkshopDoc[]
  const docBySlug = new Map(docs.map(doc => [doc.pathSlug, doc]))
  const registrations = docs.length === 0 ? [] : await Registration.find({ workshopId: { $in: docs.map(doc => String(doc._id)) } })
    .select('userId workshopId createdAt')
    .sort({ createdAt: 1 })
    .lean() as unknown as RegistrationDoc[]
  const people = await User.find({ clerkId: { $in: [...new Set(registrations.map(registration => registration.userId))] } })
    .select(PERSON_FIELDS)
    .lean<RosterPerson[]>()
  const personById = new Map(people.map(person => [person.clerkId, person]))

  return pathWorkshops.map(workshop => {
    const doc = docBySlug.get(workshop.slug)
    const workshopId = doc ? String(doc._id) : null
    return {
      slug: workshop.slug,
      number: workshop.number ?? null,
      title: workshop.title,
      dayLabel: workshop.day ? pathDayLabel(workshop.day) : null,
      time: pathTimeRange(workshop),
      location: workshop.location ?? null,
      seats: doc ? doc.maxParticipants : null,
      participants: registrations
        .filter(registration => registration.workshopId === workshopId)
        .map(registration => ({
          ...(personById.get(registration.userId) ?? { clerkId: registration.userId }),
          // Plain values only: the roster is handed to client-free server components and to the CSV.
          clerkId: registration.userId,
          chosenAt: registration.createdAt ? new Date(registration.createdAt).toISOString() : null,
        })),
    }
  })
}

/** The registration history, oldest first, with the people it mentions. */
export async function getRegistrationLog(): Promise<{ rows: RosterLogRow[]; people: RosterPerson[] }> {
  await connectDB()
  const rows = await RegistrationLog.find({})
    .select('userId workshopTitle action by at')
    .sort({ at: 1, _id: 1 })
    .lean<RosterLogRow[]>()
  const people = await User.find({ clerkId: { $in: [...new Set(rows.map(row => row.userId))] } })
    .select(PERSON_FIELDS)
    .lean<RosterPerson[]>()
  return { rows, people }
}

/** How many rows the history holds and when the latest was written. */
export async function getRegistrationLogSummary(): Promise<{ count: number; latestAt: Date | null }> {
  await connectDB()
  const [count, latest] = await Promise.all([
    RegistrationLog.countDocuments({}),
    RegistrationLog.findOne({}).sort({ at: -1 }).select('at').lean<{ at: Date } | null>(),
  ])
  return { count, latestAt: latest?.at ?? null }
}
