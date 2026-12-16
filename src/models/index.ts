import mongoose, { Schema } from 'mongoose'
import type { Document } from 'mongoose'
import type { UserRole, UserType } from '@/types/models'
import type { ProjectBlock } from '@/lib/project-blocks'

// User interface
export interface IUser extends Document {
  clerkId: string
  email: string
  firstName?: string
  lastName?: string
  role: UserRole
  userType: UserType
  phone?: string
  institution?: string // university, school or hospital
  studyUnit?: string // faculty, school profile or specialty
  studyYear?: number // year of study or school class
  city?: string
  paymentRevision?: number
  registrationRevision?: number
}

// Project interface — un proiect al asociației. Congresul este unul dintre ele.
export interface IProject extends Document {
  slug: string
  title: string
  /** Eticheta scurtă de deasupra titlului pe card, ex. „Concurs". */
  kicker?: string
  summary: string
  description?: string
  coverImage?: string
  coverPositionX?: number
  coverPositionY?: number
  order: number
  status: 'draft' | 'published'
  kind: 'congress' | 'standard' | 'announcement'
  /** Page content built in the admin; validated by `projectBlocksSchema` before every write. */
  blocks?: ProjectBlock[]
}

// Edition interface — o ediție a unui proiect (ex. MIMESISS 2025).
export interface IEdition extends Document {
  projectId: mongoose.Types.ObjectId
  year: number
  title: string
  startDate?: Date
  endDate?: Date
  status: 'upcoming' | 'active' | 'archived'
}

// Workshop interface
export interface IWorkshop extends Document {
  title: string
  description: string
  date: Date
  time: string
  location: string
  maxParticipants: number
  currentParticipants: number
  wsType: 'workshop' | 'conferinta'
  instructor: string
  status: 'active' | 'cancelled' | 'completed'
  url?: string;
  /** Opțional: workshopurile dinainte de migrare nu au ediție. */
  editionId?: mongoose.Types.ObjectId
  /**
   * Set only on PATH workshops: the `slug` of the entry in `pathWorkshops`
   * that carries the text and photos. PATH workshops form their own group for
   * the per-participant limit.
   */
  pathSlug?: string
}

// Registration interface
export interface IRegistration extends Document {
  userId: string // Clerk user ID
  workshopId: string // Workshop ID
  attendance: {
    confirmed: boolean
    confirmedAt?: Date
    confirmedBy?: string // Admin user ID who confirmed
  }
}

export interface ITicket extends Document {
  title: string // Ticket title
  type: string
  price: number // Ticket price in RON
  features: string[] // List of features
  description?: string // Optional detailed description
  enabled: boolean // Whether the ticket is available for purchase
  category: 'workshop' | 'ball' // Type of event this ticket belongs to
  maxQuantity?: number | null // Total units for sale; empty = unlimited
  workshopAccess?: boolean // Holders may register for workshops
  /**
   * Add-on: extra workshop places on top of the base limit. Only sold to, and
   * only counted for, participants who also hold a ticket with workshop access.
   */
  extraWorkshops?: number
  stockRevision?: number // Bumped by each purchase of a limited ticket
}

// User schema
const UserSchema = new Schema<IUser>({
  clerkId: { type: String, required: true, unique: true }, // unique: true creates an index
  email: { type: String, required: true, unique: true }, // unique: true creates an index
  firstName: { type: String },
  lastName: { type: String },
  paymentRevision: { type: Number, default: 0 },
  registrationRevision: { type: Number, default: 0 },
  role: { type: String, enum: ['user', 'admin', 'moderator'], default: 'user' },
  userType: { type: String, enum: ['student', 'elev', 'rezident'], default: 'student' },
  phone: { type: String, maxlength: 16 },
  institution: { type: String, maxlength: 150 },
  studyUnit: { type: String, maxlength: 150 },
  studyYear: { type: Number, min: 1, max: 12 },
  city: { type: String, maxlength: 100 },
}, {
  timestamps: true
})

// Add indexes for performance (clerkId and email already indexed via unique: true)
UserSchema.index({ role: 1 })

// Project schema
const ProjectSchema = new Schema<IProject>({
  slug: { type: String, required: true, unique: true }, // unique: true creates an index
  title: { type: String, required: true },
  kicker: { type: String, required: false },
  summary: { type: String, required: true },
  description: { type: String, required: false },
  coverImage: { type: String, required: false },
  coverPositionX: { type: Number, min: 0, max: 100, default: 50 },
  coverPositionY: { type: Number, min: 0, max: 100, default: 50 },
  order: { type: Number, default: 0 },
  status: { type: String, enum: ['draft', 'published'], default: 'draft' },
  kind: { type: String, enum: ['congress', 'standard', 'announcement'], default: 'standard' },
  blocks: { type: [Schema.Types.Mixed], default: [] },
}, {
  timestamps: true
})

// Ordinea din grila de pe homepage, filtrată după status
ProjectSchema.index({ status: 1, order: 1 })

// Edition schema
const EditionSchema = new Schema<IEdition>({
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  year: { type: Number, required: true },
  title: { type: String, required: true },
  startDate: { type: Date, required: false },
  endDate: { type: Date, required: false },
  status: { type: String, enum: ['upcoming', 'active', 'archived'], default: 'upcoming' },
}, {
  timestamps: true
})

EditionSchema.index({ projectId: 1, year: -1 })
// O singură ediție pe an per proiect
EditionSchema.index({ projectId: 1, year: 1 }, { unique: true })

// Workshop schema
const WorkshopSchema = new Schema<IWorkshop>({
  title: { type: String, required: true },
  description: { type: String, required: true },
  date: { type: Date, required: false },
  time: { type: String, required: false },
  location: { type: String, required: false },
  maxParticipants: { type: Number, required: true, min: 1 },
  currentParticipants: { type: Number, default: 0, min: 0 },
  instructor: { type: String, required: false },
  status: { type: String, enum: ['active', 'cancelled', 'completed'], default: 'active' },
  wsType: { type: String, enum: ['workshop', 'conferinta'], default: 'workshop' },
  url: { type: String, required: false },
  editionId: { type: Schema.Types.ObjectId, ref: 'Edition', required: false },
  pathSlug: { type: String, required: false },
}, {
  timestamps: true
})

// Add indexes for common queries
WorkshopSchema.index({ status: 1, date: 1 })
WorkshopSchema.index({ wsType: 1 })
WorkshopSchema.index({ date: 1 })
WorkshopSchema.index({ status: 1 })
// Programul unei ediții
WorkshopSchema.index({ editionId: 1, date: 1 })
// One document per PATH workshop; every other workshop has no slug.
WorkshopSchema.index({ pathSlug: 1 }, { unique: true, partialFilterExpression: { pathSlug: { $type: 'string' } } })

// Registration schema
const RegistrationSchema = new Schema<IRegistration>({
  userId: { type: String, required: true },
  workshopId: { type: String, required: true },
  attendance: {
    confirmed: { type: Boolean, default: false },
    confirmedAt: { type: Date },
    confirmedBy: { type: String }, // Admin user ID who confirmed
  }
}, {
  timestamps: true
})

// Create compound index to prevent duplicate registrations
RegistrationSchema.index({ userId: 1, workshopId: 1 }, { unique: true })
// Add individual indexes for common queries
RegistrationSchema.index({ userId: 1 })
RegistrationSchema.index({ workshopId: 1 })
// Index for attendance queries
RegistrationSchema.index({ 'attendance.confirmed': 1 })

/**
 * Append-only history of workshop registrations. A row is written with every
 * registration and every removal and is never updated or deleted, so the
 * history outlives the registration and the workshop it describes.
 */
export interface IRegistrationLog extends Document {
  userId: string // Clerk user ID
  workshopId: string
  /** Copied when the row is written; the workshop may be deleted later. */
  workshopTitle: string
  pathSlug?: string
  action: 'registered' | 'cancelled' | 'removed' | 'workshop_deleted'
  /** 'backfill' marks rows copied from registrations made before the history existed. */
  by: 'participant' | 'admin' | 'backfill'
  at: Date
}

const RegistrationLogSchema = new Schema<IRegistrationLog>({
  userId: { type: String, required: true },
  workshopId: { type: String, required: true },
  workshopTitle: { type: String, default: '' },
  pathSlug: { type: String, required: false },
  action: { type: String, enum: ['registered', 'cancelled', 'removed', 'workshop_deleted'], required: true },
  by: { type: String, enum: ['participant', 'admin', 'backfill'], required: true },
  at: { type: Date, required: true },
})

RegistrationLogSchema.index({ at: 1 })
RegistrationLogSchema.index({ userId: 1, workshopId: 1, at: 1 })

// Payment interface
export interface IPayment extends Document {
  clerkId: string
  stripeSessionId: string
  fulfillmentComplete?: boolean
  stripePaymentIntentId?: string
  amount: number
  currency: string
  ticketId?: string
  ticketType?: string
  ticketCategory?: 'workshop' | 'ball'
  quantity: number
  status: 'pending' | 'completed' | 'failed' | 'refunded'
  metadata?: Record<string, string>
  createdAt: Date
  updatedAt: Date
}

// Payment schema
const PaymentSchema = new Schema<IPayment>({
  clerkId: { type: String, required: true, index: true },
  stripeSessionId: { type: String, required: true, unique: true },
  stripePaymentIntentId: { type: String },
  fulfillmentComplete: { type: Boolean, default: false },
  amount: { type: Number, required: true },
  currency: { type: String, required: true, default: 'ron' },
  ticketId: { type: String, index: true },
  ticketType: { type: String, index: true },
  ticketCategory: { type: String, enum: ['workshop', 'ball'], index: true },
  quantity: { type: Number, required: true, default: 1, min: 1 },
  status: {
    type: String,
    required: true,
    enum: ['pending', 'completed', 'failed', 'refunded'],
    default: 'pending'
  },
  metadata: { type: Schema.Types.Mixed }
}, {
  timestamps: true
})

// Add compound index for common queries
PaymentSchema.index({ clerkId: 1, status: 1 })
PaymentSchema.index({ clerkId: 1, ticketType: 1 })
// Stock count per ticket
PaymentSchema.index({ ticketId: 1, status: 1 })

const TicketSchema = new Schema<ITicket>({
  title: { type: String, required: true },
  description: { type: String, required: true },
  price: { type: Number, required: true },
  features: { type: [String], required: true },
  type: { type: String, required: true },
  enabled: { type: Boolean, required: true, default: true },
  category: { type: String, enum: ['workshop', 'ball'], default: 'workshop', required: true },
  maxQuantity: { type: Number, min: 1, default: null },
  workshopAccess: { type: Boolean, default: false },
  extraWorkshops: { type: Number, min: 0, max: 5, default: 0 },
  stockRevision: { type: Number, default: 0 },
}, {
  timestamps: true
})

// Counter (for auto-incrementing sequences)
interface ICounter extends Document<string> {
  _id: string
  seq: number
}
const CounterSchema = new Schema<ICounter>({ _id: { type: String }, seq: { type: Number, default: 0 } })
export const Counter = mongoose.models.Counter || mongoose.model<ICounter>('Counter', CounterSchema)

// IssuedTicket — one document per physical ticket issued to a user
export interface IIssuedTicket extends Document {
  ticketNumber: number        // globally unique sequential number (1, 2, 3…)
  clerkId: string             // owner
  paymentId: string           // Payment._id reference
  ticketTypeId: string        // Ticket._id reference (the product)
  ticketTitle: string         // denormalized for display
  ticketType: string          // e.g. "bal"
  category: 'workshop' | 'ball'
  status: 'active' | 'used' | 'cancelled'
  /** Entries confirmed at the door. Tickets issued before this field have none. */
  entriesUsed?: number
  usedAt?: Date
  usedBy?: string
  pricePerTicket: number      // amount paid per ticket in smallest currency unit
  currency: string
  createdAt: Date
  updatedAt: Date
}
const IssuedTicketSchema = new Schema<IIssuedTicket>({
  ticketNumber: { type: Number, required: true, unique: true },
  clerkId: { type: String, required: true, index: true },
  paymentId: { type: String, required: true, index: true },
  ticketTypeId: { type: String, required: true },
  ticketTitle: { type: String, required: true },
  ticketType: { type: String, required: true },
  category: { type: String, enum: ['workshop', 'ball'], required: true },
  status: { type: String, enum: ['active', 'used', 'cancelled'], default: 'active' },
  entriesUsed: { type: Number, min: 0, default: 0 },
  usedAt: { type: Date },
  usedBy: { type: String },
  pricePerTicket: { type: Number, required: true },
  currency: { type: String, required: true, default: 'RON' },
}, { timestamps: true })
IssuedTicketSchema.index({ clerkId: 1, category: 1 })
IssuedTicketSchema.index({ clerkId: 1, ticketNumber: 1 })

if (mongoose.models.IssuedTicket) delete mongoose.models.IssuedTicket
export const IssuedTicket = mongoose.model<IIssuedTicket>('IssuedTicket', IssuedTicketSchema)


// Workshop a primit editionId; fără re-înregistrare, un model deja cached în
// dev ar rula cu schema veche și ar ignora tăcut câmpul (același motiv ca la
// Payment și Ticket mai jos).
if (mongoose.models.Workshop) delete mongoose.models.Workshop
export const Workshop = mongoose.model<IWorkshop>('Workshop', WorkshopSchema)

export const User = mongoose.models.User || mongoose.model<IUser>('User', UserSchema)
export const Registration = mongoose.models.Registration || mongoose.model<IRegistration>('Registration', RegistrationSchema)
export const RegistrationLog = mongoose.models.RegistrationLog || mongoose.model<IRegistrationLog>('RegistrationLog', RegistrationLogSchema)

export const Project = mongoose.models.Project || mongoose.model<IProject>('Project', ProjectSchema)
export const Edition = mongoose.models.Edition || mongoose.model<IEdition>('Edition', EditionSchema)

// Payment and Ticket had fields added (ticketCategory/quantity and category).
// Force re-registration so the updated schema is always used.
if (mongoose.models.Payment) delete mongoose.models.Payment
export const Payment = mongoose.model<IPayment>('Payment', PaymentSchema)

if (mongoose.models.Ticket) delete mongoose.models.Ticket
export const Ticket = mongoose.model<ITicket>('Ticket', TicketSchema)

// Import and export AppSettings separately
import AppSettings from './AppSettings'
export { AppSettings }
export type { IAppSettings } from './AppSettings'
