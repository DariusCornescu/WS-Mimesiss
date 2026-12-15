import mongoose, { Types } from 'mongoose'
import connectDB from '@/lib/mongodb'
import { Workshop, Registration, RegistrationLog, User, Ticket, Payment, IssuedTicket, Edition } from '@/models'

export type RegisterResult =
  | { ok: true }
  | {
      ok: false
      code: 'not_found' | 'not_open' | 'full' | 'duplicate' | 'user_limit' | 'time_clash' | 'ticket_required' | 'unknown'
      message: string
    }

/** Workshops a ticket with workshop access covers before any add-on. */
export const MAX_WORKSHOPS_PER_USER = 2

class RegistrationRejected extends Error {
  constructor(readonly result: RegisterResult) { super('Registration rejected') }
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000
}

interface WorkshopGate {
  wsType: 'workshop' | 'conferinta'
  status: 'active' | 'cancelled' | 'completed'
  editionId?: Types.ObjectId
  maxParticipants: number
  pathSlug?: string | null
  date?: Date | null
  time?: string | null
}

/** PATH workshops are the ones carrying a slug; the rest belong to the congress. */
function sameGroupFilter(workshop: Pick<WorkshopGate, 'pathSlug'>) {
  return workshop.pathSlug ? { $type: 'string' as const } : { $not: { $type: 'string' as const } }
}

/** Minutes of a "10:00–12:00" range; a bare start time counts as one minute. */
function slotMinutes(time: string): [number, number] | null {
  const marks = time.match(/\d{1,2}:\d{2}/g)?.map(mark => {
    const [hours, minutes] = mark.split(':').map(Number)
    return hours * 60 + minutes
  })
  if (!marks) return null
  const [start, end] = marks
  return [start, end !== undefined && end > start ? end : start + 1]
}

/** Same day and overlapping hours; workshops without a schedule never clash. */
export function sameTimeSlot(a: Pick<WorkshopGate, 'date' | 'time'>, b: Pick<WorkshopGate, 'date' | 'time'>): boolean {
  if (!a.date || !b.date || !a.time || !b.time) return false
  if (new Date(a.date).toISOString().slice(0, 10) !== new Date(b.date).toISOString().slice(0, 10)) return false
  const first = slotMinutes(a.time)
  const second = slotMinutes(b.time)
  if (!first || !second) return a.time === b.time
  return first[0] < second[1] && second[0] < first[1]
}

type Session = mongoose.ClientSession | null

export interface RegistrationChange {
  userId: string
  workshopId: string
  action: 'registered' | 'cancelled' | 'removed' | 'workshop_deleted'
  by: 'participant' | 'admin' | 'backfill'
  /** Defaults to now. */
  at?: Date
}

/**
 * Append rows to the registration history. Pass the session of the
 * transaction making the change, so the two are saved or dropped together.
 * A workshop deletion must be logged before the workshop is deleted, while
 * its title can still be read.
 */
export async function logRegistrationChanges(changes: RegistrationChange[], session: Session = null): Promise<void> {
  if (changes.length === 0) return
  const workshopIds = [...new Set(changes.map(change => change.workshopId))].filter(id => Types.ObjectId.isValid(id))
  const workshops = await Workshop.find({ _id: { $in: workshopIds } }).session(session)
    .select('title pathSlug')
    .lean() as unknown as { _id: Types.ObjectId; title: string; pathSlug?: string | null }[]
  const byId = new Map(workshops.map(workshop => [String(workshop._id), workshop]))
  const now = new Date()
  await RegistrationLog.insertMany(changes.map(change => {
    const workshop = byId.get(change.workshopId)
    return { ...change, at: change.at ?? now, workshopTitle: workshop?.title ?? '', pathSlug: workshop?.pathSlug ?? undefined }
  }), { session: session ?? undefined })
}

/**
 * Copy into the history every registration that is missing from it, such as
 * those made before the history existed. Safe to run again: a registration
 * whose latest row already says "registered" is skipped.
 */
export async function backfillRegistrationLog(): Promise<number> {
  await connectDB()
  const [registrations, latest] = await Promise.all([
    Registration.find({}).select('userId workshopId createdAt').lean() as unknown as Promise<{ userId: string; workshopId: string; createdAt?: Date }[]>,
    RegistrationLog.aggregate<{ _id: { userId: string; workshopId: string }; action: string }>([
      { $sort: { at: 1, _id: 1 } },
      { $group: { _id: { userId: '$userId', workshopId: '$workshopId' }, action: { $last: '$action' } } },
    ]),
  ])
  const logged = new Set(latest.filter(row => row.action === 'registered').map(row => `${row._id.userId} ${row._id.workshopId}`))
  const missing = registrations.filter(registration => !logged.has(`${registration.userId} ${registration.workshopId}`))
  await logRegistrationChanges(missing.map(registration => ({
    userId: registration.userId,
    workshopId: registration.workshopId,
    action: 'registered',
    by: 'backfill',
    at: registration.createdAt ?? new Date(),
  })))
  return missing.length
}

export interface WorkshopEntitlement {
  /** Holds a paid ticket with workshop access that still stands. */
  holdsTicket: boolean
  /** Extra workshop places from add-ons; 0 unless `holdsTicket`. */
  extraPlaces: number
}

/**
 * What each participant's purchases entitle them to. A purchase stands while
 * its payment is completed and not all of its issued tickets are cancelled;
 * manual payments have no issued tickets and count as they are. Only
 * purchases made after the latest archived edition ended count. Add-ons
 * extend a workshop ticket, so their places count only next to one.
 * Registration, the sale of add-ons and ticket validation all read this.
 */
export async function workshopEntitlements(userIds: string[], session: Session = null): Promise<Map<string, WorkshopEntitlement>> {
  const result = new Map<string, WorkshopEntitlement>(userIds.map(id => [id, { holdsTicket: false, extraPlaces: 0 }]))
  if (userIds.length === 0) return result
  const products = await Ticket.find({ $or: [{ workshopAccess: true }, { extraWorkshops: { $gt: 0 } }] })
    .session(session).select('_id workshopAccess extraWorkshops').lean()
  if (products.length === 0) return result
  const productById = new Map(products.map(product => [String(product._id), product]))
  // Tickets carry no edition, so a purchase made before the latest archived
  // edition ended belongs to that edition (or an earlier one) and no longer
  // opens workshops or adds places.
  const lastEnded = await Edition.findOne({ status: 'archived', endDate: { $ne: null } }).sort({ endDate: -1 })
    .session(session).select('endDate').lean() as { endDate?: Date } | null
  const payments = await Payment.find({
    clerkId: { $in: userIds }, status: 'completed', ticketId: { $in: [...productById.keys()] },
    ...(lastEnded?.endDate ? { createdAt: { $gt: lastEnded.endDate } } : {}),
  })
    .session(session).select('_id clerkId ticketId quantity').lean()
  if (payments.length === 0) return result
  const issued = await IssuedTicket.find({ paymentId: { $in: payments.map(payment => String(payment._id)) } })
    .session(session).select('paymentId status').lean()
  const withTickets = new Set<string>()
  const withLiveTicket = new Set<string>()
  for (const ticket of issued) {
    withTickets.add(ticket.paymentId)
    if (ticket.status !== 'cancelled') withLiveTicket.add(ticket.paymentId)
  }
  const addOnPlaces = new Map<string, number>()
  for (const payment of payments) {
    const paymentId = String(payment._id)
    if (withTickets.has(paymentId) && !withLiveTicket.has(paymentId)) continue
    const product = productById.get(String(payment.ticketId))
    const entitlement = result.get(payment.clerkId)
    if (!product || !entitlement) continue
    if (product.workshopAccess) entitlement.holdsTicket = true
    const places = product.extraWorkshops ?? 0
    if (places > 0) addOnPlaces.set(payment.clerkId, (addOnPlaces.get(payment.clerkId) ?? 0) + places * (payment.quantity || 1))
  }
  for (const [userId, places] of addOnPlaces) {
    const entitlement = result.get(userId)
    if (entitlement?.holdsTicket) entitlement.extraPlaces = places
  }
  return result
}

/**
 * A participant may pick workshops once they hold a paid ticket of a type the
 * organisers marked as giving workshop access. Add-ons are sold against the
 * same rule.
 */
export async function holdsWorkshopTicket(userId: string, session: Session = null) {
  return (await workshopEntitlements([userId], session)).get(userId)?.holdsTicket ?? false
}

/** Extra workshop places bought as add-ons, counted only next to a workshop ticket. */
async function extraWorkshopPlaces(userId: string, session: Session) {
  return (await workshopEntitlements([userId], session)).get(userId)?.extraPlaces ?? 0
}

/**
 * Drops the workshop places a participant no longer pays for and frees their
 * seats. Runs inside the caller's transaction (a refund), after the purchase
 * was marked refunded, so the entitlement read here is the one that remains.
 * Without a ticket every place goes; with a ticket but a lost add-on only the
 * places above the limit go, newest first. Only active workshops of the active
 * edition are touched, and confirmed attendance is never undone.
 * Returns the ids of the workshops that were released.
 */
export async function releaseUnentitledRegistrations(userId: string, session: mongoose.ClientSession): Promise<string[]> {
  const edition = await Edition.findOne({ status: 'active' }).sort({ year: -1 })
    .session(session).select('_id').lean() as { _id: Types.ObjectId } | null
  if (!edition) return []
  const registrations = await Registration.find({ userId }).session(session)
    .select('_id workshopId attendance createdAt').sort({ createdAt: -1, _id: -1 })
    .lean<{ _id: Types.ObjectId; workshopId: string; attendance?: { confirmed?: boolean } }[]>()
  const ids = registrations.map(reg => reg.workshopId).filter(id => Types.ObjectId.isValid(id))
  if (ids.length === 0) return []
  const current = await Workshop.find({ _id: { $in: ids }, wsType: 'workshop', status: 'active', editionId: edition._id })
    .session(session).select('_id').lean()
  const currentIds = new Set(current.map(workshop => String(workshop._id)))
  const held = registrations.filter(reg => currentIds.has(reg.workshopId))
  const entitlement = (await workshopEntitlements([userId], session)).get(userId)
  const limit = entitlement?.holdsTicket ? MAX_WORKSHOPS_PER_USER + entitlement.extraPlaces : 0
  let excess = held.length - limit
  if (excess <= 0) return []
  const released: typeof held = []
  for (const reg of held) {
    if (excess === 0) break
    if (reg.attendance?.confirmed) continue
    released.push(reg)
    excess--
  }
  if (released.length === 0) return []
  // Same lock as registration, so a refund and a new choice cannot interleave.
  await User.updateOne({ clerkId: userId }, { $inc: { registrationRevision: 1 } }, { session })
  await Registration.deleteMany({ _id: { $in: released.map(reg => reg._id) } }, { session })
  for (const reg of released) {
    await Workshop.updateOne({ _id: reg.workshopId, currentParticipants: { $gt: 0 } }, { $inc: { currentParticipants: -1 } }, { session })
  }
  await logRegistrationChanges(released.map(reg => ({ userId, workshopId: reg.workshopId, action: 'removed' as const, by: 'admin' as const })), session)
  return released.map(reg => reg.workshopId)
}

export type CancelResult =
  | { ok: true }
  | { ok: false; code: 'not_found' | 'not_open' | 'attended' | 'unknown'; message: string }

/**
 * Public cancellation, held to the same window as registration: the workshop
 * must be active and in the active edition, a workshop's deadline must not
 * have passed, and confirmed attendance cannot be undone.
 */
export async function cancelUserRegistration(opts: {
  userId: string
  workshopId: string
  /** null = no active edition, so nothing can be cancelled. */
  activeEditionId: string | null
  registrationDeadline?: Date | null
}): Promise<CancelResult> {
  const { userId, workshopId, activeEditionId, registrationDeadline } = opts
  await connectDB()
  if (!Types.ObjectId.isValid(workshopId)) return { ok: false, code: 'not_found', message: 'Nu există o înscriere de anulat.' }
  try {
    return await mongoose.connection.transaction(async session => {
      await User.updateOne({ clerkId: userId }, { $inc: { registrationRevision: 1 } }, { session })
      const registration = await Registration.findOne({ userId, workshopId }).session(session)
        .select('_id attendance').lean() as { _id: Types.ObjectId; attendance?: { confirmed?: boolean } } | null
      if (!registration) return { ok: false, code: 'not_found', message: 'Nu există o înscriere de anulat.' } as CancelResult
      if (registration.attendance?.confirmed) {
        return { ok: false, code: 'attended', message: 'Prezența ta a fost deja confirmată, așa că înscrierea nu mai poate fi anulată.' } as CancelResult
      }
      const workshop = await Workshop.findById(workshopId).session(session)
        .select('wsType status editionId').lean() as Pick<WorkshopGate, 'wsType' | 'status' | 'editionId'> | null
      if (!workshop || workshop.status !== 'active' || activeEditionId === null || String(workshop.editionId ?? '') !== activeEditionId) {
        return { ok: false, code: 'not_open', message: 'Înscrierea la această activitate nu mai poate fi anulată.' } as CancelResult
      }
      if (workshop.wsType === 'workshop' && registrationDeadline && registrationDeadline < new Date()) {
        return { ok: false, code: 'not_open', message: 'Termenul limită a trecut, așa că înscrierea nu mai poate fi anulată.' } as CancelResult
      }
      await Registration.deleteOne({ _id: registration._id }, { session })
      await Workshop.updateOne({ _id: workshopId, currentParticipants: { $gt: 0 } }, { $inc: { currentParticipants: -1 } }, { session })
      await logRegistrationChanges([{ userId, workshopId, action: 'cancelled', by: 'participant' }], session)
      return { ok: true } as CancelResult
    })
  } catch {
    console.error('Cancellation transaction failed')
    return { ok: false, code: 'unknown', message: 'A apărut o eroare. Te rugăm încearcă din nou.' }
  }
}

/**
 * Give up a PATH choice and free its seat, in one transaction. Returns false
 * when there was nothing to remove or the workshop is not a PATH one.
 */
export async function cancelPathChoice(userId: string, workshopId: string): Promise<boolean> {
  await connectDB()
  if (!Types.ObjectId.isValid(workshopId)) return false
  return mongoose.connection.transaction(async session => {
    await User.updateOne({ clerkId: userId }, { $inc: { registrationRevision: 1 } }, { session })
    const workshop = await Workshop.exists({ _id: workshopId, pathSlug: { $type: 'string' } }).session(session)
    if (!workshop) return false
    const deleted = await Registration.findOneAndDelete({ userId, workshopId }, { session })
    if (!deleted) return false
    await Workshop.updateOne({ _id: workshopId, currentParticipants: { $gt: 0 } }, { $inc: { currentParticipants: -1 } }, { session })
    await logRegistrationChanges([{ userId, workshopId, action: 'cancelled', by: 'participant' }], session)
    return true
  })
}

/** Serialize each user's registrations and commit seat/count changes together. */
export async function registerUserForWorkshop(opts: {
  userId: string
  workshopId: string
  /**
   * Public-flow edition scoping: the workshop must belong to this edition.
   * null = registrations closed (no active edition); undefined = no edition
   * filter.
   */
  activeEditionId?: string | null
  /** Registration deadline applied to wsType 'workshop' (public flow only). */
  registrationDeadline?: Date | null
  registrationStartTime?: Date | null
  /**
   * Admin manual assignment: skips the status/edition/deadline gates but
   * keeps the capacity, per-user and duplicate guards.
   */
  adminOverride?: boolean
  /**
   * Public flow: a wsType 'workshop' needs a paid ticket with workshop
   * access. Conferences and admin assignment are not affected.
   */
  requireTicket?: boolean
  /** PATH choice flow: only a workshop carrying a `pathSlug` is accepted. */
  pathOnly?: boolean
}): Promise<RegisterResult> {
  const { userId, workshopId, activeEditionId, registrationDeadline, registrationStartTime, adminOverride, requireTicket, pathOnly } = opts

  await connectDB()

  if (!Types.ObjectId.isValid(workshopId)) {
    return { ok: false, code: 'not_found', message: 'Workshop-ul nu a fost găsit' }
  }

  try {
    let transactionAttempt = 0
    return await mongoose.connection.transaction(async session => {
      // Desynchronise retries competing for the same workshop document.
      // Wait before the first DB operation, not while holding a transaction lock.
      if (transactionAttempt++ > 0) {
        const ceiling = Math.min(1000, 50 * 2 ** Math.min(transactionAttempt, 5))
        await new Promise<void>(resolve => setTimeout(resolve, Math.random() * ceiling))
      }
      const owner = await User.findOneAndUpdate({ clerkId: userId }, { $inc: { registrationRevision: 1 } }, { session })
      if (!owner) return { ok: false, code: 'not_found', message: 'Profilul participantului nu a fost găsit.' } as RegisterResult
      const workshop = await Workshop.findById(workshopId).session(session)
        .select('wsType status editionId maxParticipants pathSlug date time')
        .lean() as WorkshopGate | null

      if (!workshop || (pathOnly && !workshop.pathSlug)) {
        return { ok: false, code: 'not_found', message: 'Workshop-ul nu a fost găsit' }
      }

      if (!adminOverride) {
        if (registrationStartTime && registrationStartTime > new Date()) return { ok: false, code: 'not_open', message: 'Înscrierile nu au început.' } as RegisterResult
        if (activeEditionId === null) {
          return { ok: false, code: 'not_open', message: 'Înscrierile nu sunt deschise momentan' }
        }
        if (workshop.status !== 'active') {
          return { ok: false, code: 'not_open', message: 'Înscrierile pentru acest workshop sunt închise' }
        }
        if (activeEditionId !== undefined && String(workshop.editionId ?? '') !== activeEditionId) {
          return { ok: false, code: 'not_open', message: 'Înscrierile nu sunt deschise momentan' }
        }
        if (workshop.wsType === 'workshop' && registrationDeadline && registrationDeadline < new Date()) {
          return { ok: false, code: 'not_open', message: 'Termenul limită pentru înregistrări la workshop-uri a expirat' }
        }
        if (requireTicket && workshop.wsType === 'workshop' && !(await holdsWorkshopTicket(userId, session))) {
          return { ok: false, code: 'ticket_required', message: 'Pentru a te înscrie la workshopuri ai nevoie de un bilet cu acces la workshopuri. Îl poți cumpăra din pagina „Cumpără bilet”.' }
        }
      }

      // Claim the contested seat before the per-user query work. Any later
      // business rejection must throw so this reservation rolls back.
      if (workshop.wsType === 'workshop') {
        const reserveFilter: Record<string, unknown> = {
          _id: workshopId,
          $expr: { $lt: ['$currentParticipants', '$maxParticipants'] },
        }
        if (!adminOverride) {
          reserveFilter.status = 'active'
          if (typeof activeEditionId === 'string') reserveFilter.editionId = new Types.ObjectId(activeEditionId)
        }
        const reserved = await Workshop.findOneAndUpdate(reserveFilter, { $inc: { currentParticipants: 1 } }, { session })
        if (!reserved) {
          if (await Registration.exists({ userId, workshopId }).session(session)) {
            return { ok: false, code: 'duplicate', message: 'Ești deja înregistrat la acest workshop' }
          }
          return { ok: false, code: 'full', message: 'Nu mai sunt locuri disponibile la acest workshop' }
        }
      } else {
        await Workshop.updateOne({ _id: workshopId }, { $inc: { currentParticipants: 1 } }, { session })
      }

      // The unique index is a second backstop; a business rejection aborts
      // the transaction including its early seat reservation.
      const existing = await Registration.exists({ userId, workshopId }).session(session)
      if (existing) {
        throw new RegistrationRejected({ ok: false, code: 'duplicate', message: 'Ești deja înregistrat la acest workshop' })
      }

      if (workshop.wsType === 'workshop') {
        const others = await Registration.find({ userId, workshopId: { $ne: workshopId } })
          .session(session).select('workshopId')
          .lean()
        const otherIds = others
          .map(reg => reg.workshopId)
          .filter(id => Types.ObjectId.isValid(id))
          .map(id => new Types.ObjectId(id))
        // The limit is counted inside one group, so PATH choices and congress
        // registrations never use up each other's places. Registrations from
        // earlier editions are never cleaned up, so only the same edition counts.
        const sameGroup = otherIds.length === 0
          ? []
          : await Workshop.find({ _id: { $in: otherIds }, wsType: 'workshop', pathSlug: sameGroupFilter(workshop), ...(workshop.editionId ? { editionId: workshop.editionId } : {}) })
            .session(session).select('date time')
            .lean() as Pick<WorkshopGate, 'date' | 'time'>[]
        const userWorkshopCount = sameGroup.length

        if (workshop.pathSlug && sameGroup.some(other => sameTimeSlot(other, workshop))) {
          throw new RegistrationRejected({
            ok: false,
            code: 'time_clash',
            message: 'Ai deja un workshop ales în același interval orar.',
          })
        }

        if (userWorkshopCount >= MAX_WORKSHOPS_PER_USER) {
          const limit = MAX_WORKSHOPS_PER_USER + await extraWorkshopPlaces(userId, session)
          if (userWorkshopCount >= limit) {
            const addOnForSale = limit === MAX_WORKSHOPS_PER_USER
              && await Ticket.exists({ extraWorkshops: { $gt: 0 }, workshopAccess: { $ne: true }, enabled: true }).session(session)
            throw new RegistrationRejected({
              ok: false,
              code: 'user_limit',
              message: `Poți fi înregistrat la maxim ${limit} workshop-uri simultan`
                + (addOnForSale ? '. Poți adăuga un workshop suplimentar din pagina „Cumpără bilet”.' : ''),
            })
          }
        }

      }

      await Registration.create([{ userId, workshopId }], { session })
      await logRegistrationChanges([{ userId, workshopId, action: 'registered', by: adminOverride ? 'admin' : 'participant' }], session)
      return { ok: true } as RegisterResult
    })
  } catch (error) {
    if (error instanceof RegistrationRejected) return error.result
    if (isDuplicateKeyError(error)) return { ok: false, code: 'duplicate', message: 'Ești deja înregistrat la acest workshop' }
    console.error('Registration transaction failed')
    return { ok: false, code: 'unknown', message: 'A apărut o eroare. Te rugăm încearcă din nou.' }
  }
}
