import assert from 'node:assert/strict'
import test, { before, after, beforeEach } from 'node:test'
import mongoose from 'mongoose'
import crypto from 'node:crypto'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import { load } from './helpers/load-ts.mjs'

const zodModule = await import('zod')
let database, models, attempts, security, fulfillment, purchase, settings
const intents = new Map()
const keys = new Map()
let stripeCreates = 0
const stripe = { paymentIntents: {
  create: async (params, options) => {
    if (keys.has(options.idempotencyKey)) return keys.get(options.idempotencyKey)
    const intent = { ...params, id: 'pi_' + (++stripeCreates), client_secret: 'test_secret', status: 'requires_payment_method', amount_received: 0 }
    keys.set(options.idempotencyKey, intent); intents.set(intent.id, intent); return intent
  },
  retrieve: async id => intents.get(id),
  cancel: async id => { const intent = intents.get(id); intent.status = 'canceled'; return intent },
} }
const connection = { default: async () => mongoose, __esModule: true }
const response = { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } }
before(async () => {
  // Never consumes MONGODB_URI: the test owns its temporary replica set.
  database = await MongoMemoryReplSet.create({ binary: { version: '7.0.24' }, replSet: { count: 1, storageEngine: 'wiredTiger', ip: '127.0.0.1' } })
  await mongoose.connect(database.getUri(), { dbName: 'asmm_security_test' })
  const appSettings = load('src/models/AppSettings.ts', { mongoose })
  models = load('src/models/index.ts', { mongoose, './AppSettings': appSettings })
  attempts = load('src/models/PaymentAttempt.ts', { mongoose })
  security = load('src/lib/request-security.ts', { mongoose, 'node:crypto': crypto, 'next/server': response, '@/lib/mongodb': connection })
  const policy = load('src/lib/payment-policy.ts', { '@/lib/request-security': security })
  purchase = load('src/lib/payment-attempts.ts', {
    mongoose, '@/lib/mongodb': connection, '@/models': models, '@/models/PaymentAttempt': attempts,
    '@/lib/stripe': { stripe }, '@/lib/settings': { getUncachedAppSettings: async () => settings },
    '@/lib/registration-profile': load('src/lib/registration-profile.ts'), '@/lib/payment-policy': policy, '@/lib/request-security': security,
    '@/lib/ticket-stock': load('src/lib/ticket-stock.ts', { '@/models': models, '@/models/PaymentAttempt': attempts }),
    '@/lib/registration': load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models }),
    '@/lib/ticket-products': load('src/lib/ticket-products.ts'),
  })
  const registrationModule = load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models })
  fulfillment = load('src/lib/payment-fulfillment.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models, '@/models/PaymentAttempt': attempts, '@/lib/registration': registrationModule })
  await Promise.all(Object.values(mongoose.models).map(model => model.init()))
}, { timeout: 240000 })
after(async () => { await mongoose.disconnect(); await database?.stop() })
beforeEach(async () => {
  for (const model of Object.values(mongoose.models)) await model.deleteMany({})
  settings = { paymentsEnabled: true, eventMode: 'ball', ballMaxTicketsPerUser: 2 }
  intents.clear(); keys.clear(); stripeCreates = 0
  await models.User.create({ clerkId: 'buyer', email: 'buyer@example.com', firstName: 'Ana', lastName: 'Popescu', userType: 'student', role: 'user', phone: '0722123456', institution: 'UMF' })
})
async function product(overrides = {}) {
  return models.Ticket.create({ title: 'Bal', description: 'Bilet de test', type: 'bal', price: 20, category: 'ball', enabled: true, features: [], ...overrides })
}
async function paid(quantity = 2) {
  const ticket = await product()
  const attempt = await purchase.reservePayment('buyer', String(ticket._id), quantity)
  const intent = await purchase.intentForAttempt(attempt)
  intent.status = 'succeeded'; intent.amount_received = intent.amount
  return { ticket, attempt, intent }
}
test('20 concurrent requests reserve only one purchase and one Stripe intent', async () => {
  const ticket = await product()
  const reservations = await Promise.all(Array.from({ length: 20 }, () => purchase.reservePayment('buyer', String(ticket._id), 2)))
  assert.equal(new Set(reservations.map(a => String(a._id))).size, 1)
  const results = await Promise.all(reservations.map(purchase.intentForAttempt))
  assert.equal(new Set(results.map(i => i.id)).size, 1)
  assert.equal(stripeCreates, 1)
  assert.equal(await attempts.PaymentAttempt.countDocuments(), 1)
})
test('different products started at once never leave two open checkouts', async () => {
  const first = await product(); const second = await product({ type: 'bal2' })
  const results = await Promise.allSettled([purchase.reservePayment('buyer', String(first._id), 2), purchase.reservePayment('buyer', String(second._id), 2)])
  assert.ok(results.some(r => r.status === 'fulfilled'))
  assert.equal(await attempts.PaymentAttempt.countDocuments({ clerkId: 'buyer', status: 'pending' }), 1)
  // A checkout that never reached Stripe is released without creating an intent for it.
  assert.equal(stripeCreates, 0)
})
test('20 replayed webhook events issue exactly the purchased quantity', async () => {
  const { intent } = await paid()
  await Promise.all(Array.from({ length: 20 }, () => fulfillment.fulfillPayment(intent)))
  assert.equal(await models.Payment.countDocuments(), 1)
  assert.equal(await models.IssuedTicket.countDocuments(), 2)
  assert.equal((await attempts.PaymentAttempt.findOne()).status, 'completed')
  assert.equal((await models.Counter.findById('issuedTicket')).seq, 2)
})
test('transaction rolls back a failure during ticket issuance and a retry recovers', async () => {
  const { intent } = await paid()
  const original = models.IssuedTicket.create
  let writes = 0
  models.IssuedTicket.create = function (...args) { if (++writes === 2) throw Error('simulated interruption'); return original.apply(this, args) }
  try { await assert.rejects(fulfillment.fulfillPayment(intent), /simulated interruption/) }
  finally { models.IssuedTicket.create = original }
  assert.equal(await models.Payment.countDocuments(), 0)
  assert.equal(await models.IssuedTicket.countDocuments(), 0)
  assert.equal((await attempts.PaymentAttempt.findOne()).status, 'pending')
  assert.equal(await models.Counter.countDocuments(), 0)
  await fulfillment.fulfillPayment(intent)
  assert.equal(await models.IssuedTicket.countDocuments(), 2)
  assert.equal((await models.Counter.findById('issuedTicket')).seq, 2)
})
test('completed purchases count towards cap across different ball products', async () => {
  const { intent } = await paid(); await fulfillment.fulfillPayment(intent)
  const another = await product({ type: 'other' })
  await assert.rejects(purchase.reservePayment('buyer', String(another._id), 1), e => e.status === 409)
})
test('forged reservation metadata cannot issue tickets', async () => {
  const { intent } = await paid()
  await assert.rejects(fulfillment.fulfillPayment({ ...intent, amount: intent.amount + 1, amount_received: intent.amount + 1 }))
  await assert.rejects(fulfillment.fulfillPayment({ ...intent, metadata: { ...intent.metadata, quantity: '3' } }))
  assert.equal(await models.Payment.countDocuments(), 0)
  assert.equal(await models.IssuedTicket.countDocuments(), 0)
})
test('cancellation is owner-scoped and releases reservation only after Stripe cancellation', async () => {
  const ticket = await product()
  const attempt = await purchase.reservePayment('buyer', String(ticket._id), 2)
  const intent = await purchase.intentForAttempt(attempt)
  await purchase.cancelPendingPayment('other')
  assert.equal(intent.status, 'requires_payment_method')
  await purchase.cancelPendingPayment('buyer')
  assert.equal(intent.status, 'canceled')
  assert.equal((await attempts.PaymentAttempt.findById(attempt._id)).status, 'cancelled')
  const replacement = await purchase.reservePayment('buyer', String(ticket._id), 1)
  assert.notEqual(String(replacement._id), String(attempt._id))
})
test('a checkout Stripe never created is cancelled without asking Stripe to create it', async () => {
  const ticket = await product()
  const attempt = await purchase.reservePayment('buyer', String(ticket._id), 1)
  await purchase.cancelPendingPayment('buyer')
  assert.equal(stripeCreates, 0)
  assert.equal((await attempts.PaymentAttempt.findById(attempt._id)).status, 'cancelled')
  await purchase.reservePayment('buyer', String(ticket._id), 2)
})
test('an intent created after its checkout was cancelled is closed at Stripe and never returned', async () => {
  const ticket = await product()
  const attempt = await purchase.reservePayment('buyer', String(ticket._id), 1)
  await purchase.cancelPendingPayment('buyer')
  await assert.rejects(purchase.intentForAttempt(attempt), e => e.code === 'payment_cancelled')
  assert.equal(stripeCreates, 1)
  assert.equal([...intents.values()][0].status, 'canceled')
})
test('a total under the 2 RON card minimum is refused before reaching Stripe', async () => {
  const ticket = await product({ price: 1 })
  await assert.rejects(purchase.reservePayment('buyer', String(ticket._id), 1), e => e.code === 'amount_too_small')
  assert.equal(await attempts.PaymentAttempt.countDocuments(), 0)
})
test('successful or processing payments cannot release a purchase slot early', async () => {
  const { intent } = await paid()
  await assert.rejects(purchase.cancelPendingPayment('buyer'), e => e.status === 409)
  intent.status = 'processing'
  await assert.rejects(purchase.cancelPendingPayment('buyer'), e => e.status === 409)
  assert.equal((await attempts.PaymentAttempt.findOne()).status, 'pending')
})
test('unknown old Stripe creation is not retried after the idempotency window', async () => {
  const ticket = await product()
  const attempt = await purchase.reservePayment('buyer', String(ticket._id), 1)
  attempt.createdAt = new Date(Date.now() - 25 * 60 * 60 * 1000)
  await assert.rejects(purchase.intentForAttempt(attempt), e => e.code === 'payment_review')
  assert.equal(stripeCreates, 0)
})
test('distributed rate limit accepts only configured request count under concurrency', async () => {
  const results = await Promise.allSettled(Array.from({ length: 25 }, () => security.limitRequests('buyer', 'fixture', 10)))
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 10)
  assert.equal(results.filter(r => r.status === 'rejected' && r.reason.status === 429).length, 15)
})
test('simultaneous QR confirmations can consume an active ticket only once', async () => {
  const { intent } = await paid(1); await fulfillment.fulfillPayment(intent)
  const ticket = await models.IssuedTicket.findOne()
  const { PATCH } = statusRoute('moderator')
  const responses = await Promise.all(Array.from({ length: 10 }, () => PATCH({ json: async () => ({ ticketId: String(ticket._id), status: 'used' }) })))
  assert.equal(responses.filter(r => r.status === 200).length, 1)
  assert.equal(responses.filter(r => r.status === 409).length, 9)
  assert.equal((await PATCH({ json: async () => ({ ticketId: String(ticket._id), status: 'active' }) })).status, 403)
})
function statusRoute(role) {
  const registration = load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models })
  const entries = load('src/lib/ticket-entries.ts')
  return load('src/app/api/admin/tickets/status/route.ts', {
    'next/server': response, '@/models': models,
    '@/lib/validation': load('src/lib/validation.ts', { zod: zodModule }),
    '@/lib/auth': { requireRole: async () => ({ role }), toAuthResponse: () => null },
    '@/lib/ticket-entries': entries,
    '@/lib/ticket-entitlements': load('src/lib/ticket-entitlements.ts', { mongoose, '@/models': models, '@/lib/registration': registration, '@/lib/ticket-entries': entries }),
  })
}
async function workshopTicket({ withAddOn }) {
  settings = { paymentsEnabled: true, eventMode: 'workshops' }
  const base = await product({ category: 'workshop', type: 'path', price: 50, workshopAccess: true })
  const addOn = await product({ category: 'workshop', type: 'path-extra', price: 20, extraWorkshops: 1 })
  const attempt = await purchase.reservePayment('buyer', String(base._id), 1, withAddOn ? String(addOn._id) : undefined)
  const intent = await purchase.intentForAttempt(attempt)
  intent.status = 'succeeded'; intent.amount_received = intent.amount
  await fulfillment.fulfillPayment(intent)
  return { ticket: await models.IssuedTicket.findOne(), base, addOn }
}
const scan = (PATCH, ticket, status = 'used') => PATCH({ json: async () => ({ ticketId: String(ticket._id), status }) })
test('a workshop ticket admits its holder once per workshop it covers, however many scans arrive', async () => {
  const { ticket } = await workshopTicket({ withAddOn: false })
  const { PATCH } = statusRoute('moderator')
  const responses = await Promise.all(Array.from({ length: 10 }, () => scan(PATCH, ticket)))
  assert.equal(responses.filter(r => r.status === 200).length, 2)
  assert.equal(responses.filter(r => r.status === 409).length, 8)
  const stored = await models.IssuedTicket.findById(ticket._id)
  assert.equal(stored.entriesUsed, 2)
  assert.equal(stored.status, 'used')
})
test('the add-on gives a third entry, also when bought after the ticket was used up', async () => {
  const { ticket } = await workshopTicket({ withAddOn: true })
  const { PATCH } = statusRoute('moderator')
  const first = await scan(PATCH, ticket)
  assert.deepEqual([first.body.entries.allowed, first.body.entries.used, first.body.entries.remaining], [3, 1, 2])
  assert.equal(first.body.ticket.status, 'active')
  await scan(PATCH, ticket)
  const third = await scan(PATCH, ticket)
  assert.equal(third.body.entries.remaining, 0)
  assert.equal(third.body.ticket.status, 'used')
  assert.equal((await scan(PATCH, ticket)).status, 409)

  await models.Payment.deleteMany({}); await models.IssuedTicket.deleteMany({}); await attempts.PaymentAttempt.deleteMany({}); await models.Ticket.deleteMany({})
  const later = await workshopTicket({ withAddOn: false })
  await scan(PATCH, later.ticket); await scan(PATCH, later.ticket)
  assert.equal((await scan(PATCH, later.ticket)).status, 409)
  await payFor(later.addOn)
  const extra = await scan(PATCH, later.ticket)
  assert.equal(extra.status, 200)
  assert.equal(extra.body.entries.used, 3)
  assert.equal((await scan(PATCH, later.ticket)).status, 409)
})
test('an admin can give the last entry back and a cancelled ticket admits nobody', async () => {
  const { ticket } = await workshopTicket({ withAddOn: false })
  const admin = statusRoute('admin').PATCH
  await scan(admin, ticket); await scan(admin, ticket)
  const undone = await scan(admin, ticket, 'active')
  assert.deepEqual([undone.body.entries.used, undone.body.entries.remaining, undone.body.ticket.status], [1, 1, 'active'])
  assert.equal((await scan(admin, ticket)).status, 200)
  await scan(admin, ticket, 'cancelled')
  assert.equal((await scan(admin, ticket)).status, 409)
})

test('parallel registrations cannot exceed two workshops per participant', async () => {
  const registration = load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models })
  const workshops = await models.Workshop.create(Array.from({ length: 6 }, (_, i) => ({ title: 'Atelier ' + i, description: 'Test', wsType: 'workshop', maxParticipants: 20 })))
  const results = await Promise.all(workshops.map(w => registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(w._id) })))
  assert.equal(results.filter(r => r.ok).length, 2)
  assert.equal(await models.Registration.countDocuments({ userId: 'buyer' }), 2)
  const counts = await models.Workshop.find().lean()
  assert.equal(counts.reduce((sum, w) => sum + w.currentParticipants, 0), 2)
})
test('workshop registration failure rolls back the reserved seat', async () => {
  const registration = load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models })
  const workshop = await models.Workshop.create({ title: 'Atelier', description: 'Test', wsType: 'workshop', maxParticipants: 1 })
  const original = models.Registration.create
  models.Registration.create = async () => { throw Error('simulated interruption') }
  try { assert.equal((await registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(workshop._id) })).ok, false) }
  finally { models.Registration.create = original }
  assert.equal((await models.Workshop.findById(workshop._id)).currentParticipants, 0)
  assert.equal(await models.Registration.countDocuments(), 0)
})

test('direct workshop registration cannot bypass the opening date', async () => {
  const registration = load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models })
  const workshop = await models.Workshop.create({ title: 'Atelier', description: 'Test', wsType: 'workshop', maxParticipants: 1 })
  const result = await registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(workshop._id), registrationStartTime: new Date(Date.now() + 60000) })
  assert.equal(result.code, 'not_open')
  assert.equal(await models.Registration.countDocuments(), 0)
})

test('historical partial issuance allocates only missing numbers', async () => {
  const { ticket, intent } = await paid(2)
  const payment = await models.Payment.create({ clerkId: 'buyer', stripeSessionId: intent.id, amount: intent.amount, quantity: 2, status: 'completed', ticketId: String(ticket._id), ticketType: ticket.type, ticketCategory: 'ball' })
  await models.Counter.create({ _id: 'issuedTicket', seq: 1 })
  await models.IssuedTicket.create({ ticketNumber: 1, clerkId: 'buyer', paymentId: String(payment._id), ticketTypeId: String(ticket._id), ticketTitle: ticket.title, ticketType: ticket.type, category: 'ball', pricePerTicket: 2000 })
  await fulfillment.fulfillPayment(intent)
  assert.deepEqual(await models.IssuedTicket.distinct('ticketNumber'), [1, 2])
  assert.equal((await models.Counter.findById('issuedTicket')).seq, 2)
  assert.equal((await models.Payment.findById(payment._id)).fulfillmentComplete, true)
})

test('replay after refund cannot consume numbers or issue tickets again', async () => {
  const { intent } = await paid(2)
  await fulfillment.fulfillPayment(intent)
  await models.Payment.updateOne({ stripeSessionId: intent.id }, { $set: { status: 'refunded' } })
  await fulfillment.fulfillPayment(intent)
  assert.equal((await models.Payment.findOne()).status, 'refunded')
  assert.equal((await models.Counter.findById('issuedTicket')).seq, 2)
  assert.equal(await models.IssuedTicket.countDocuments(), 2)
})

test('a refund that arrives before fulfillment stops tickets from being issued later', async () => {
  const { intent, attempt } = await paid(2)
  assert.equal((await fulfillment.refundPayment(intent.id)).refunded, false)
  assert.equal((await attempts.PaymentAttempt.findById(attempt._id)).status, 'cancelled')
  await assert.rejects(fulfillment.fulfillPayment(intent), /cancelled before fulfillment/)
  assert.equal(await models.IssuedTicket.countDocuments(), 0)
})

test('duplicate registration at full capacity keeps duplicate result and counter', async () => {
  const registration = load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models })
  const workshop = await models.Workshop.create({ title: 'Last place', description: 'Test', maxParticipants: 1 })
  const input = { userId: 'buyer', workshopId: String(workshop._id) }
  assert((await registration.registerUserForWorkshop(input)).ok)
  assert.equal((await registration.registerUserForWorkshop(input)).code, 'duplicate')
  assert.equal((await models.Workshop.findById(workshop._id)).currentParticipants, 1)
})

async function buyers(count) {
  await models.User.create(Array.from({ length: count }, (_, i) => ({ clerkId: 'buyer' + i, email: 'buyer' + i + '@example.com', firstName: 'Ana', lastName: 'Popescu', userType: 'student', role: 'user', phone: '0722123456', institution: 'UMF' })))
  return Array.from({ length: count }, (_, i) => 'buyer' + i)
}
test('concurrent buyers cannot reserve more than the ticket stock', async () => {
  settings = { paymentsEnabled: true, eventMode: 'workshops' }
  const ticket = await product({ category: 'workshop', type: 'activ', maxQuantity: 5 })
  const results = await Promise.allSettled((await buyers(30)).map(id => purchase.reservePayment(id, String(ticket._id), 1)))
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 5)
  assert.ok(results.filter(r => r.status === 'rejected').every(r => r.reason.code === 'sold_out'))
  assert.equal(await attempts.PaymentAttempt.countDocuments({ status: 'pending' }), 5)
})
test('paid tickets keep their stock and a cancelled checkout returns it', async () => {
  settings = { paymentsEnabled: true, eventMode: 'workshops' }
  const ticket = await product({ category: 'workshop', type: 'activ', maxQuantity: 2 })
  const [first, second, third] = await buyers(3)
  const attempt = await purchase.reservePayment(first, String(ticket._id), 1)
  const intent = await purchase.intentForAttempt(attempt)
  intent.status = 'succeeded'; intent.amount_received = intent.amount
  await fulfillment.fulfillPayment(intent)
  await purchase.intentForAttempt(await purchase.reservePayment(second, String(ticket._id), 1))
  await assert.rejects(purchase.reservePayment(third, String(ticket._id), 1), e => e.code === 'sold_out')
  await purchase.cancelPendingPayment(second)
  await purchase.reservePayment(third, String(ticket._id), 1)
  await assert.rejects(purchase.reservePayment(second, String(ticket._id), 1), e => e.code === 'sold_out')
})
test('an abandoned checkout is released for the next buyer, a recent or paid one is not', async () => {
  settings = { paymentsEnabled: true, eventMode: 'workshops' }
  const ticket = await product({ category: 'workshop', type: 'activ', maxQuantity: 1 })
  const [first, second, third] = await buyers(3)
  const attempt = await purchase.reservePayment(first, String(ticket._id), 1)
  const intent = await purchase.intentForAttempt(attempt)
  await assert.rejects(purchase.reservePayment(second, String(ticket._id), 1), e => e.code === 'sold_out')
  assert.equal(intent.status, 'requires_payment_method')
  const old = new Date(Date.now() - 31 * 60 * 1000)
  await attempts.PaymentAttempt.collection.updateOne({ _id: attempt._id }, { $set: { createdAt: old, lastActiveAt: old } })
  const replacement = await purchase.reservePayment(second, String(ticket._id), 1)
  assert.equal(intent.status, 'canceled')
  assert.equal((await attempts.PaymentAttempt.findById(attempt._id)).status, 'cancelled')
  // The replacement's payment is already going through: it must keep the unit.
  const paying = await purchase.intentForAttempt(replacement)
  paying.status = 'processing'
  await attempts.PaymentAttempt.collection.updateOne({ _id: replacement._id }, { $set: { createdAt: old, lastActiveAt: old } })
  await assert.rejects(purchase.reservePayment(third, String(ticket._id), 1), e => e.code === 'sold_out')
  assert.equal((await attempts.PaymentAttempt.findById(replacement._id)).status, 'pending')
})
test('a checkout opened long ago but handed out again recently keeps its hold', async () => {
  settings = { paymentsEnabled: true, eventMode: 'workshops' }
  const ticket = await product({ category: 'workshop', type: 'activ', maxQuantity: 1 })
  const [first, second] = await buyers(2)
  const old = new Date(Date.now() - 35 * 60 * 1000)
  const attempt = await purchase.reservePayment(first, String(ticket._id), 1)
  await attempts.PaymentAttempt.collection.updateOne({ _id: attempt._id }, { $set: { createdAt: old, lastActiveAt: old } })
  // The buyer comes back to the same choice: the checkout is reused and its client secret handed out again.
  const { intent } = await purchase.checkoutIntent(await purchase.reservePayment(first, String(ticket._id), 1))
  await assert.rejects(purchase.reservePayment(second, String(ticket._id), 1), e => e.code === 'sold_out')
  assert.equal(intent.status, 'requires_payment_method')
  assert.equal((await attempts.PaymentAttempt.findById(attempt._id)).status, 'pending')
})
test('a stale checkout waiting on 3-D Secure or confirmation is never cancelled', async () => {
  settings = { paymentsEnabled: true, eventMode: 'workshops' }
  const ticket = await product({ category: 'workshop', type: 'activ', maxQuantity: 1 })
  const [first, second] = await buyers(2)
  const attempt = await purchase.reservePayment(first, String(ticket._id), 1)
  const { intent } = await purchase.checkoutIntent(attempt)
  const old = new Date(Date.now() - 31 * 60 * 1000)
  await attempts.PaymentAttempt.collection.updateOne({ _id: attempt._id }, { $set: { createdAt: old, lastActiveAt: old } })
  for (const status of ['requires_action', 'requires_confirmation']) {
    intent.status = status
    assert.equal(await purchase.releaseStaleHolds(String(ticket._id)), 0)
    await assert.rejects(purchase.reservePayment(second, String(ticket._id), 1), e => e.code === 'sold_out')
    assert.equal(intent.status, status)
  }
  assert.equal((await attempts.PaymentAttempt.findById(attempt._id)).status, 'pending')
})
test('a checkout whose intent was cancelled at Stripe restarts with a fresh one', async () => {
  const ticket = await product()
  const attempt = await purchase.reservePayment('buyer', String(ticket._id), 1)
  const { intent: first } = await purchase.checkoutIntent(attempt)
  first.status = 'canceled' // cancelled at Stripe, the database not updated yet
  const { attempt: fresh, intent: second } = await purchase.checkoutIntent(await purchase.reservePayment('buyer', String(ticket._id), 1))
  assert.notEqual(String(fresh._id), String(attempt._id))
  assert.notEqual(second.id, first.id)
  assert.equal(second.status, 'requires_payment_method')
  assert.equal((await attempts.PaymentAttempt.findById(attempt._id)).status, 'cancelled')
  assert.equal(await attempts.PaymentAttempt.countDocuments({ status: 'pending' }), 1)
})
test('the public count leaves out stale holds, the reservation count keeps them', async () => {
  settings = { paymentsEnabled: true, eventMode: 'workshops' }
  const ticket = await product({ category: 'workshop', type: 'activ', maxQuantity: 1 })
  const [first] = await buyers(1)
  const attempt = await purchase.reservePayment(first, String(ticket._id), 1)
  const stock = load('src/lib/ticket-stock.ts', { '@/models': models, '@/models/PaymentAttempt': attempts })
  const id = String(ticket._id)
  assert.equal((await stock.ticketsTaken([id], undefined, { activeHoldsOnly: true })).get(id), 1)
  const old = new Date(Date.now() - 31 * 60 * 1000)
  await attempts.PaymentAttempt.collection.updateOne({ _id: attempt._id }, { $set: { createdAt: old, lastActiveAt: old } })
  assert.equal((await stock.ticketsTaken([id], undefined, { activeHoldsOnly: true })).get(id), 0)
  assert.equal((await stock.ticketsTaken([id])).get(id), 1)
  // Rows written before lastActiveAt existed fall back to createdAt.
  await attempts.PaymentAttempt.collection.updateOne({ _id: attempt._id }, { $unset: { lastActiveAt: '' } })
  assert.equal((await stock.ticketsTaken([id], undefined, { activeHoldsOnly: true })).get(id), 0)
})
test('a ticket without a stock limit is not capped', async () => {
  settings = { paymentsEnabled: true, eventMode: 'workshops' }
  const ticket = await product({ category: 'workshop', type: 'activ' })
  const results = await Promise.allSettled((await buyers(12)).map(id => purchase.reservePayment(id, String(ticket._id), 1)))
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 12)
})
test('congress tickets cannot be reserved before the sales start time', async () => {
  const ticket = await product({ category: 'workshop', type: 'activ' })
  settings = { paymentsEnabled: true, eventMode: 'workshops', ticketSalesStartTime: new Date(Date.now() + 60000).toISOString() }
  await assert.rejects(purchase.reservePayment('buyer', String(ticket._id), 1), e => e.status === 403)
  assert.equal(await attempts.PaymentAttempt.countDocuments(), 0)
  settings = { paymentsEnabled: true, eventMode: 'workshops', ticketSalesStartTime: new Date(Date.now() - 1000).toISOString() }
  await purchase.reservePayment('buyer', String(ticket._id), 1)
})

test('a congress ticket type the buyer already owns is refused with a code the checkout can act on', async () => {
  settings = { paymentsEnabled: true, eventMode: 'workshops' }
  const ticket = await product({ category: 'workshop', type: 'activ' })
  await payFor(ticket)
  await assert.rejects(purchase.reservePayment('buyer', String(ticket._id), 1), e => e.status === 409 && e.code === 'already_owned')
  assert.equal(await attempts.PaymentAttempt.countDocuments(), 0)
})

async function workshopSetup() {
  const registration = load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models })
  const workshop = await models.Workshop.create({ title: 'Atelier', description: 'Test', wsType: 'workshop', maxParticipants: 5 })
  const conference = await models.Workshop.create({ title: 'Conferință', description: 'Test', wsType: 'conferinta', maxParticipants: 5 })
  const register = (w, extra = {}) => registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(w._id), requireTicket: true, ...extra })
  return { workshop, conference, register }
}
async function payFor(ticket) {
  return models.Payment.create({ clerkId: 'buyer', stripeSessionId: 'pi_' + ticket._id, amount: 2000, quantity: 1, status: 'completed', ticketId: String(ticket._id), ticketType: ticket.type, ticketCategory: 'workshop' })
}
test('workshop registration needs a paid ticket with workshop access', async () => {
  const { workshop, conference, register } = await workshopSetup()
  assert.equal((await register(workshop)).code, 'ticket_required')
  assert.equal((await models.Workshop.findById(workshop._id)).currentParticipants, 0)
  // A ticket without workshop access is not enough.
  await payFor(await product({ category: 'workshop', type: 'pasiv' }))
  assert.equal((await register(workshop)).code, 'ticket_required')
  // Conferences and admin assignment stay open.
  assert.equal((await register(conference)).ok, true)
  assert.equal((await register(workshop, { adminOverride: true })).ok, true)
})
test('a paid ticket with workshop access opens registration; refund or cancellation closes it', async () => {
  const { workshop, register } = await workshopSetup()
  const ticket = await product({ category: 'workshop', type: 'activ', workshopAccess: true })
  // An unpaid checkout does not count.
  await models.Payment.create({ clerkId: 'buyer', stripeSessionId: 'pi_pending', amount: 2000, quantity: 1, status: 'pending', ticketId: String(ticket._id) })
  assert.equal((await register(workshop)).code, 'ticket_required')
  const payment = await payFor(ticket)
  assert.equal((await register(workshop)).ok, true)
  await models.Registration.deleteMany({})
  const issued = await models.IssuedTicket.create({ ticketNumber: 1, clerkId: 'buyer', paymentId: String(payment._id), ticketTypeId: String(ticket._id), ticketTitle: ticket.title, ticketType: ticket.type, category: 'workshop', pricePerTicket: 2000 })
  assert.equal((await register(workshop)).ok, true)
  await models.Registration.deleteMany({})
  await models.IssuedTicket.updateOne({ _id: issued._id }, { $set: { status: 'cancelled' } })
  assert.equal((await register(workshop)).code, 'ticket_required')
  await models.IssuedTicket.updateOne({ _id: issued._id }, { $set: { status: 'used' } })
  await models.Payment.updateOne({ _id: payment._id }, { $set: { status: 'refunded' } })
  assert.equal((await register(workshop)).code, 'ticket_required')
})
test("another participant's ticket does not open registration", async () => {
  const { workshop, register } = await workshopSetup()
  const ticket = await product({ category: 'workshop', type: 'activ', workshopAccess: true })
  await models.Payment.create({ clerkId: 'other', stripeSessionId: 'pi_other', amount: 2000, quantity: 1, status: 'completed', ticketId: String(ticket._id) })
  assert.equal((await register(workshop)).code, 'ticket_required')
})

test('a workshop add-on can be bought only while a workshop ticket stands', async () => {
  settings = { paymentsEnabled: true, eventMode: 'workshops' }
  const base = await product({ category: 'workshop', type: 'path', price: 50, workshopAccess: true })
  const addOn = await product({ category: 'workshop', type: 'path-extra', price: 20, extraWorkshops: 1 })
  await assert.rejects(purchase.reservePayment('buyer', String(addOn._id), 1), e => e.code === 'base_ticket_required')
  assert.equal(await attempts.PaymentAttempt.countDocuments(), 0)
  // Another participant's ticket does not unlock it.
  await models.Payment.create({ clerkId: 'other', stripeSessionId: 'pi_other', amount: 5000, quantity: 1, status: 'completed', ticketId: String(base._id) })
  await assert.rejects(purchase.reservePayment('buyer', String(addOn._id), 1), e => e.code === 'base_ticket_required')
  const payment = await payFor(base)
  const attempt = await purchase.reservePayment('buyer', String(addOn._id), 1)
  assert.equal(attempt.amount, 2000)
  await attempts.PaymentAttempt.deleteMany({})
  await models.Payment.updateOne({ _id: payment._id }, { $set: { status: 'refunded' } })
  await assert.rejects(purchase.reservePayment('buyer', String(addOn._id), 1), e => e.code === 'base_ticket_required')
})
test('a paid add-on raises the workshop limit from two to three while the base ticket stands', async () => {
  const registration = load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models })
  const workshops = await models.Workshop.create(Array.from({ length: 4 }, (_, i) => ({ title: 'Atelier ' + i, description: 'Test', wsType: 'workshop', maxParticipants: 20 })))
  const register = (w, extra = {}) => registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(w._id), requireTicket: true, ...extra })
  const base = await product({ category: 'workshop', type: 'path', price: 50, workshopAccess: true })
  const addOn = await product({ category: 'workshop', type: 'path-extra', price: 20, extraWorkshops: 1 })
  const basePayment = await payFor(base)
  assert.equal((await register(workshops[0])).ok, true)
  assert.equal((await register(workshops[1])).ok, true)
  const limited = await register(workshops[2])
  assert.equal(limited.code, 'user_limit')
  assert.match(limited.message, /maxim 2 .*suplimentar/)
  await payFor(addOn)
  assert.equal((await register(workshops[2])).ok, true)
  const full = await register(workshops[3])
  assert.equal(full.code, 'user_limit')
  assert.match(full.message, /maxim 3/)
  // Without a standing base ticket the add-on adds nothing, even for admins.
  await models.Registration.deleteMany({ workshopId: String(workshops[2]._id) })
  await models.Payment.updateOne({ _id: basePayment._id }, { $set: { status: 'refunded' } })
  assert.equal((await register(workshops[2], { adminOverride: true })).code, 'user_limit')
})

test('workshops from an earlier edition do not count toward the current limit', async () => {
  const registration = load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models })
  const oldEdition = new mongoose.Types.ObjectId()
  const currentEdition = new mongoose.Types.ObjectId()
  const make = (editionId, i) => ({ title: 'Atelier ' + i, description: 'Test', wsType: 'workshop', maxParticipants: 20, editionId })
  const [old1, old2] = await models.Workshop.create([make(oldEdition, 1), make(oldEdition, 2)])
  const [now1, now2, now3] = await models.Workshop.create([make(currentEdition, 3), make(currentEdition, 4), make(currentEdition, 5)])
  await models.Registration.create([{ userId: 'buyer', workshopId: String(old1._id) }, { userId: 'buyer', workshopId: String(old2._id) }])
  await payFor(await product({ category: 'workshop', type: 'path', price: 50, workshopAccess: true }))
  const register = w => registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(w._id), requireTicket: true })
  assert.equal((await register(now1)).ok, true)
  assert.equal((await register(now2)).ok, true)
  assert.equal((await register(now3)).code, 'user_limit')
})

async function offerSetup() {
  const { base, addOn } = await bundle()
  const happy = await product({ category: 'workshop', type: 'path-happy-hour', price: 50, workshopAccess: true, extraWorkshops: 1 })
  const now = Date.now()
  const window = (start, end) => ({ offerTicketId: String(happy._id), offerStartsAt: new Date(now + start).toISOString(), offerEndsAt: new Date(now + end).toISOString() })
  return { base, addOn, happy, window }
}
test('a limited offer sells only its ticket inside the window and never outside it', async () => {
  const { base, addOn, happy, window } = await offerSetup()
  settings = { ...settings, ...window(-60000, 60000) }
  await assert.rejects(purchase.reservePayment('buyer', String(base._id), 1), e => e.code === 'offer_window')
  await assert.rejects(purchase.reservePayment('buyer', String(base._id), 1, String(addOn._id)), e => e.code === 'offer_window')
  assert.equal((await purchase.reservePayment('buyer', String(happy._id), 1)).amount, 5000)
  await attempts.PaymentAttempt.deleteMany({})
  // Before and after the window the offer ticket is off sale and the usual tickets are back.
  for (const outside of [window(60000, 120000), window(-120000, -60000)]) {
    settings = { paymentsEnabled: true, eventMode: 'workshops', ...outside }
    await assert.rejects(purchase.reservePayment('buyer', String(happy._id), 1), e => e.code === 'offer_window')
    assert.equal((await purchase.reservePayment('buyer', String(base._id), 1, String(addOn._id))).amount, 7000)
    await attempts.PaymentAttempt.deleteMany({})
  }
})
test('the offer ticket is one ticket with three workshops and three entries, and takes no add-on', async () => {
  const { base, addOn, happy, window } = await offerSetup()
  settings = { ...settings, ...window(-60000, 60000) }
  await assert.rejects(purchase.reservePayment('buyer', String(happy._id), 1, String(addOn._id)), e => e.code === 'extra_place_owned')
  const attempt = await purchase.reservePayment('buyer', String(happy._id), 1)
  const intent = await purchase.intentForAttempt(attempt)
  intent.status = 'succeeded'; intent.amount_received = intent.amount
  await fulfillment.fulfillPayment(intent)
  const issued = await models.IssuedTicket.find().lean()
  assert.equal(issued.length, 1)
  assert.equal(issued[0].pricePerTicket, 5000)
  // After the window neither a second workshop ticket nor the add-on is sold to this buyer.
  settings = { paymentsEnabled: true, eventMode: 'workshops', ...window(-120000, -60000) }
  await assert.rejects(purchase.reservePayment('buyer', String(base._id), 1), e => e.code === 'workshop_ticket_owned')
  await assert.rejects(purchase.reservePayment('buyer', String(addOn._id), 1), e => e.code === 'extra_place_owned')
  assert.equal(await attempts.PaymentAttempt.countDocuments({ status: 'pending' }), 0)
  // Three workshops to choose and three entries at the door.
  const registration = load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models })
  const workshops = await models.Workshop.create(Array.from({ length: 4 }, (_, i) => ({ title: 'Atelier ' + i, description: 'Test', wsType: 'workshop', maxParticipants: 20 })))
  const results = []
  for (const w of workshops) results.push(await registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(w._id), requireTicket: true }))
  assert.deepEqual(results.map(r => r.ok), [true, true, true, false])
  const { PATCH } = statusRoute('moderator')
  const scans = []
  for (let i = 0; i < 4; i++) scans.push((await scan(PATCH, issued[0])).status)
  assert.deepEqual(scans, [200, 200, 200, 409])
})
test('someone who already holds a workshop ticket cannot buy the offer as a second one', async () => {
  const { base, happy, window } = await offerSetup()
  await payFor(base)
  settings = { ...settings, ...window(-60000, 60000) }
  await assert.rejects(purchase.reservePayment('buyer', String(happy._id), 1), e => e.code === 'workshop_ticket_owned')
  assert.equal(await attempts.PaymentAttempt.countDocuments(), 0)
})

async function bundle() {
  settings = { paymentsEnabled: true, eventMode: 'workshops' }
  const base = await product({ category: 'workshop', type: 'path', price: 50, workshopAccess: true })
  const addOn = await product({ category: 'workshop', type: 'path-extra', price: 20, extraWorkshops: 1 })
  return { base, addOn }
}
test('a workshop ticket and its add-on are paid together and fulfilled as two purchases', async () => {
  const { base, addOn } = await bundle()
  const attempt = await purchase.reservePayment('buyer', String(base._id), 1, String(addOn._id))
  assert.equal(attempt.amount, 7000)
  assert.equal(attempt.addOnAmount, 2000)
  const intent = await purchase.intentForAttempt(attempt)
  assert.equal(intent.amount, 7000)
  assert.equal(intent.metadata.addOnTicketId, String(addOn._id))
  // The profile name travels with the payment, so Stripe shows who paid.
  assert.equal(attempt.buyerName, 'Ana Popescu')
  assert.equal(intent.metadata.buyerName, 'Ana Popescu')
  intent.status = 'succeeded'; intent.amount_received = intent.amount
  await Promise.all(Array.from({ length: 10 }, () => fulfillment.fulfillPayment(intent)))
  const payments = await models.Payment.find().sort({ amount: -1 }).lean()
  assert.deepEqual(payments.map(p => [p.ticketType, p.amount, p.stripePaymentIntentId]), [['path', 5000, intent.id], ['path-extra', 2000, intent.id]])
  // Only the ticket is an entry ticket; the add-on gets no number.
  const issued = await models.IssuedTicket.find().lean()
  assert.equal(issued.length, 1)
  assert.equal(issued[0].pricePerTicket, 5000)
  assert.equal((await attempts.PaymentAttempt.findById(attempt._id)).status, 'completed')
  // The add-on cannot be bought a second time on its own.
  await assert.rejects(purchase.reservePayment('buyer', String(addOn._id), 1), e => e.status === 409)
  // Three workshops are now open to the buyer.
  const registration = load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models })
  const workshops = await models.Workshop.create(Array.from({ length: 4 }, (_, i) => ({ title: 'Atelier ' + i, description: 'Test', wsType: 'workshop', maxParticipants: 20 })))
  const results = []
  for (const w of workshops) results.push(await registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(w._id), requireTicket: true }))
  assert.deepEqual(results.map(r => r.ok), [true, true, true, false])
})
test('an add-on joins only a ticket with workshop access and a changed choice replaces the open checkout', async () => {
  const { base, addOn } = await bundle()
  const plain = await product({ category: 'workshop', type: 'pasiv', price: 30 })
  await assert.rejects(purchase.reservePayment('buyer', String(plain._id), 1, String(addOn._id)), e => e.code === 'base_ticket_required')
  await assert.rejects(purchase.reservePayment('buyer', String(base._id), 1, String(plain._id)), e => e.status === 404)
  await assert.rejects(purchase.reservePayment('buyer', String(addOn._id), 1, String(addOn._id)), e => e.status === 400)
  assert.equal(await attempts.PaymentAttempt.countDocuments(), 0)
  const first = await purchase.reservePayment('buyer', String(base._id), 1, String(addOn._id))
  // The same choice resumes the open checkout.
  assert.equal(String((await purchase.reservePayment('buyer', String(base._id), 1, String(addOn._id)))._id), String(first._id))
  const firstIntent = await purchase.intentForAttempt(first)
  // Dropping the add-on before paying cancels that checkout at Stripe and opens a new one.
  const second = await purchase.reservePayment('buyer', String(base._id), 1)
  assert.notEqual(String(second._id), String(first._id))
  assert.equal(second.amount, 5000)
  assert.equal(firstIntent.status, 'canceled')
  assert.equal((await attempts.PaymentAttempt.findById(first._id)).status, 'cancelled')
  // Adding it back works the same way.
  const third = await purchase.reservePayment('buyer', String(base._id), 1, String(addOn._id))
  assert.equal(third.amount, 7000)
  assert.equal(await attempts.PaymentAttempt.countDocuments({ status: 'pending' }), 1)
})
test('a checkout that is paid or still processing is never replaced by a new choice', async () => {
  const { base, addOn } = await bundle()
  const first = await purchase.reservePayment('buyer', String(base._id), 1)
  const intent = await purchase.intentForAttempt(first)
  for (const status of ['processing', 'succeeded']) {
    intent.status = status
    await assert.rejects(purchase.reservePayment('buyer', String(base._id), 1, String(addOn._id)), e => e.status === 409)
    assert.equal((await attempts.PaymentAttempt.findById(first._id)).status, 'pending')
  }
  assert.equal(await attempts.PaymentAttempt.countDocuments(), 1)
})
test('an add-on held by an open checkout counts against its stock', async () => {
  const { base, addOn } = await bundle()
  await models.Ticket.updateOne({ _id: addOn._id }, { $set: { maxQuantity: 1 } })
  await purchase.reservePayment('buyer', String(base._id), 1, String(addOn._id))
  await models.User.create({ clerkId: 'second', email: 'second@example.com', firstName: 'Ion', lastName: 'Pop', userType: 'student', role: 'user', phone: '0722123457', institution: 'UMF' })
  await assert.rejects(purchase.reservePayment('second', String(base._id), 1, String(addOn._id)), e => e.code === 'sold_out')
  // The ticket alone is still for sale.
  await purchase.reservePayment('second', String(base._id), 1)
})
test('forged add-on metadata cannot create an add-on purchase', async () => {
  const { base, addOn } = await bundle()
  const attempt = await purchase.reservePayment('buyer', String(base._id), 1)
  const intent = await purchase.intentForAttempt(attempt)
  intent.status = 'succeeded'; intent.amount_received = intent.amount
  const forged = { ...intent, amount: 7000, amount_received: 7000, metadata: { ...intent.metadata, addOnTicketId: String(addOn._id), addOnTicketType: 'path-extra', addOnAmount: '2000' } }
  await assert.rejects(fulfillment.fulfillPayment(forged))
  assert.equal(await models.Payment.countDocuments(), 0)
})

test('a ticket cannot be reserved until the profile has a phone and an institution', async () => {
  const ticket = await product()
  await models.User.updateOne({ clerkId: 'buyer' }, { $unset: { phone: '' } })
  await assert.rejects(purchase.reservePayment('buyer', String(ticket._id), 1), e => e.code === 'profile_incomplete')
  await models.User.updateOne({ clerkId: 'buyer' }, { $set: { phone: '0722123456' }, $unset: { institution: '' } })
  await assert.rejects(purchase.reservePayment('buyer', String(ticket._id), 1), e => e.code === 'profile_incomplete')
  assert.equal(await attempts.PaymentAttempt.countDocuments(), 0)
  await models.User.updateOne({ clerkId: 'buyer' }, { $set: { institution: 'UMF' } })
  await purchase.reservePayment('buyer', String(ticket._id), 1)
})

async function editionWorkshops(count, maxParticipants = 5) {
  const edition = await models.Edition.create({ projectId: new mongoose.Types.ObjectId(), year: 2026, title: 'Ediția curentă', status: 'active' })
  const workshops = await models.Workshop.create(Array.from({ length: count }, (_, i) => ({ title: 'Atelier ' + i, description: 'Test', wsType: 'workshop', maxParticipants, editionId: edition._id })))
  const registration = load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models })
  const register = w => registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(w._id), requireTicket: true, activeEditionId: String(edition._id) })
  return { edition, workshops, register, registration }
}
const seats = async w => (await models.Workshop.findById(w._id)).currentParticipants
async function workshopPayment(ticket, id, amount = 5000) {
  return models.Payment.create({ clerkId: 'buyer', stripeSessionId: id, stripePaymentIntentId: id, amount, quantity: 1, status: 'completed', ticketId: String(ticket._id), ticketCategory: 'workshop' })
}
test('a refunded workshop ticket gives its seats back', async () => {
  const { workshops, register } = await editionWorkshops(2, 2)
  const ticket = await product({ category: 'workshop', type: 'path', price: 50, workshopAccess: true })
  await workshopPayment(ticket, 'pi_seat')
  assert.equal((await register(workshops[0])).ok, true)
  assert.equal((await register(workshops[1])).ok, true)
  // Another participant keeps their place.
  await models.Registration.create({ userId: 'other', workshopId: String(workshops[0]._id) })
  await models.Workshop.updateOne({ _id: workshops[0]._id }, { $inc: { currentParticipants: 1 } })
  assert.equal((await fulfillment.refundPayment('pi_seat')).refunded, true)
  assert.equal(await models.Registration.countDocuments({ userId: 'buyer' }), 0)
  assert.equal(await models.Registration.countDocuments({ userId: 'other' }), 1)
  assert.equal(await seats(workshops[0]), 1)
  assert.equal(await seats(workshops[1]), 0)
})
test('a refund keeps seats while another ticket stands, and never undoes confirmed attendance', async () => {
  const { workshops, register } = await editionWorkshops(2)
  const ticket = await product({ category: 'workshop', type: 'path', price: 50, workshopAccess: true })
  await workshopPayment(ticket, 'pi_first')
  await workshopPayment(ticket, 'pi_second')
  assert.equal((await register(workshops[0])).ok, true)
  assert.equal((await register(workshops[1])).ok, true)
  await fulfillment.refundPayment('pi_first')
  assert.equal(await models.Registration.countDocuments({ userId: 'buyer' }), 2)
  await models.Registration.updateOne({ workshopId: String(workshops[0]._id) }, { $set: { 'attendance.confirmed': true } })
  await fulfillment.refundPayment('pi_second')
  assert.deepEqual((await models.Registration.find({ userId: 'buyer' })).map(r => r.workshopId), [String(workshops[0]._id)])
  assert.equal(await seats(workshops[0]), 1)
  assert.equal(await seats(workshops[1]), 0)
})
test('a ticket bought for an archived edition does not open the current one', async () => {
  const { workshops, register } = await editionWorkshops(1)
  const ticket = await product({ category: 'workshop', type: 'path', price: 50, workshopAccess: true })
  const old = await workshopPayment(ticket, 'pi_old')
  await models.Payment.collection.updateOne({ _id: old._id }, { $set: { createdAt: new Date('2025-10-01T00:00:00Z') } })
  await models.Edition.create({ projectId: new mongoose.Types.ObjectId(), year: 2025, title: 'Ediția trecută', status: 'archived', endDate: new Date('2025-11-16T23:59:59Z') })
  assert.equal((await register(workshops[0])).code, 'ticket_required')
  await workshopPayment(ticket, 'pi_new')
  assert.equal((await register(workshops[0])).ok, true)
})
test('cancelling keeps to the registration window, the edition and confirmed attendance', async () => {
  const { edition, workshops, register, registration } = await editionWorkshops(2)
  await workshopPayment(await product({ category: 'workshop', type: 'path', price: 50, workshopAccess: true }), 'pi_cancel')
  const cancel = (w, extra = {}) => registration.cancelUserRegistration({ userId: 'buyer', workshopId: String(w._id), activeEditionId: String(edition._id), ...extra })
  assert.equal((await register(workshops[0])).ok, true)
  assert.equal((await register(workshops[1])).ok, true)
  assert.equal((await cancel(workshops[0], { registrationDeadline: new Date(Date.now() - 1000) })).code, 'not_open')
  assert.equal((await cancel(workshops[0], { activeEditionId: null })).code, 'not_open')
  assert.equal((await cancel(workshops[0], { activeEditionId: String(new mongoose.Types.ObjectId()) })).code, 'not_open')
  await models.Workshop.updateOne({ _id: workshops[0]._id }, { $set: { status: 'completed' } })
  assert.equal((await cancel(workshops[0])).code, 'not_open')
  await models.Workshop.updateOne({ _id: workshops[0]._id }, { $set: { status: 'active' } })
  await models.Registration.updateOne({ workshopId: String(workshops[1]._id) }, { $set: { 'attendance.confirmed': true } })
  assert.equal((await cancel(workshops[1])).code, 'attended')
  assert.equal(await models.Registration.countDocuments({ userId: 'buyer' }), 2)
  assert.equal((await cancel(workshops[0], { registrationDeadline: new Date(Date.now() + 60000) })).ok, true)
  assert.equal(await seats(workshops[0]), 0)
  assert.equal((await cancel(workshops[0])).code, 'not_found')
})
test('a refunded add-on drops only the newest place above the limit', async () => {
  const { workshops, register } = await editionWorkshops(3)
  const base = await product({ category: 'workshop', type: 'path', price: 50, workshopAccess: true })
  const addOn = await product({ category: 'workshop', type: 'path-extra', price: 20, extraWorkshops: 1 })
  await workshopPayment(base, 'pi_base')
  await workshopPayment(addOn, 'pi_extra', 2000)
  for (const w of workshops) assert.equal((await register(w)).ok, true)
  await fulfillment.refundPayment('pi_extra')
  const kept = (await models.Registration.find({ userId: 'buyer' })).map(r => r.workshopId).sort()
  assert.deepEqual(kept, [String(workshops[0]._id), String(workshops[1]._id)].sort())
  assert.equal(await seats(workshops[2]), 0)
})

// Admin removal of a manual payment
function paymentDeleteRoute() {
  return load('src/app/api/admin/payments/delete/route.ts', {
    'next/server': response, '@/lib/mongodb': connection, '@/models': models,
    '@/lib/auth': { requireRole: async () => ({ role: 'admin' }), toAuthResponse: () => null },
    '@/lib/validation': load('src/lib/validation.ts', { zod: zodModule }),
  })
}
async function manualPayment(ticketOverrides = {}) {
  const ticket = await product({ category: 'workshop', type: 'congres', ...ticketOverrides })
  const payment = await models.Payment.create({ clerkId: 'buyer', stripeSessionId: 'manual_test_buyer', amount: 0, currency: 'RON', ticketId: String(ticket._id), ticketCategory: 'workshop', status: 'completed' })
  await models.IssuedTicket.create({ ticketNumber: 1, clerkId: 'buyer', paymentId: String(payment._id), ticketTypeId: String(ticket._id), ticketTitle: 'Congres', ticketType: 'congres', category: 'workshop', pricePerTicket: 0 })
  return payment
}
const deletePayment = (paymentId) => paymentDeleteRoute().DELETE({ json: async () => ({ paymentId }) })

test('deleting a manual payment cancels its tickets instead of erasing them', async () => {
  const payment = await manualPayment()
  const result = await deletePayment(String(payment._id))
  assert.equal(result.status, 200)
  assert.equal(await models.Payment.countDocuments(), 0)
  const tickets = await models.IssuedTicket.find({ paymentId: String(payment._id) }).lean()
  assert.equal(tickets.length, 1)
  assert.equal(tickets[0].status, 'cancelled')
})
test('a manual payment whose ticket was scanned at the door is kept', async () => {
  const payment = await manualPayment()
  await models.IssuedTicket.updateOne({ paymentId: String(payment._id) }, { $set: { entriesUsed: 1 } })
  const result = await deletePayment(String(payment._id))
  assert.equal(result.status, 409)
  assert.match(result.body.error, /scanate/)
  assert.equal(await models.Payment.countDocuments(), 1)
})
test('a manual workshop ticket with registrations is kept until they are released', async () => {
  const payment = await manualPayment({ workshopAccess: true })
  const workshop = await models.Workshop.create({ title: 'Atelier', description: 'Test', wsType: 'workshop', maxParticipants: 20 })
  await models.Registration.create({ userId: 'buyer', workshopId: String(workshop._id) })
  const result = await deletePayment(String(payment._id))
  assert.equal(result.status, 409)
  assert.match(result.body.error, /înscriere/)
  assert.equal(await models.Payment.countDocuments(), 1)
  assert.equal(await models.IssuedTicket.countDocuments({ status: 'active' }), 1)
})
test('a Stripe payment cannot be deleted from the admin', async () => {
  const payment = await models.Payment.create({ clerkId: 'buyer', stripeSessionId: 'cs_live_x', stripePaymentIntentId: 'pi_live_x', amount: 2000, currency: 'RON', status: 'completed' })
  const result = await deletePayment(String(payment._id))
  assert.equal(result.status, 409)
  assert.match(result.body.error, /Stripe/)
})

/** `ticket` overrides the PATH ticket the buyer holds, e.g. one that includes a third workshop. */
async function pathSetupFor(ticket = {}) {
  const registration = load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models })
  await payFor(await product({ category: 'workshop', type: 'path', workshopAccess: true, ...ticket }))
  const pathWorkshop = (slug, extra = {}) => models.Workshop.create({ title: 'PATH ' + slug, description: 'Test', wsType: 'workshop', maxParticipants: 5, pathSlug: slug, ...extra })
  const choose = (w, extra = {}) => registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(w._id), requireTicket: true, pathOnly: true, ...extra })
  return { registration, pathWorkshop, choose }
}
const pathSetup = () => pathSetupFor()
test('PATH choices and congress registrations use separate limits', async () => {
  const { registration, pathWorkshop, choose } = await pathSetup()
  const congress = await models.Workshop.create(Array.from({ length: 2 }, (_, i) => ({ title: 'Congres ' + i, description: 'Test', wsType: 'workshop', maxParticipants: 5 })))
  for (const w of congress) assert((await registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(w._id) })).ok)
  const [a, b, c] = await Promise.all(['a', 'b', 'c'].map(slug => pathWorkshop(slug)))
  assert((await choose(a)).ok)
  assert((await choose(b)).ok)
  assert.equal((await choose(c)).code, 'user_limit')
  assert.equal((await models.Workshop.findById(c._id)).currentParticipants, 0)
  // And the other way round: two PATH choices leave the congress limit alone.
  const third = await models.Workshop.create({ title: 'Congres 2', description: 'Test', wsType: 'workshop', maxParticipants: 5 })
  assert.equal((await registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(third._id) })).code, 'user_limit')
})
test('the PATH flow refuses a workshop that is not a PATH one', async () => {
  const { choose } = await pathSetup()
  const congress = await models.Workshop.create({ title: 'Congres', description: 'Test', wsType: 'workshop', maxParticipants: 5 })
  assert.equal((await choose(congress)).code, 'not_found')
  assert.equal(await models.Registration.countDocuments(), 0)
})
test('two PATH workshops in the same time slot cannot both be chosen', async () => {
  const { pathWorkshop, choose } = await pathSetup()
  const day = new Date('2026-12-04T00:00:00Z')
  const first = await pathWorkshop('a', { date: day, time: '10:00' })
  const sameSlot = await pathWorkshop('b', { date: day, time: '10:00' })
  const later = await pathWorkshop('c', { date: day, time: '13:00' })
  assert((await choose(first)).ok)
  assert.equal((await choose(sameSlot)).code, 'time_clash')
  assert.equal((await models.Workshop.findById(sameSlot._id)).currentParticipants, 0)
  assert((await choose(later)).ok)
  assert.equal(await models.Registration.countDocuments({ userId: 'buyer' }), 2)
})
test('PATH workshops with overlapping hours clash; back-to-back ones do not', async () => {
  const { registration, pathWorkshop, choose } = await pathSetup()
  const slot = (date, time) => ({ date: new Date(date + 'T00:00:00Z'), time })
  const clash = (a, b) => registration.sameTimeSlot(a, b) && registration.sameTimeSlot(b, a)
  assert.equal(clash(slot('2026-12-04', '10:00–14:00'), slot('2026-12-04', '12:00–14:00')), true)
  assert.equal(clash(slot('2026-12-04', '09:30–12:00'), slot('2026-12-04', '10:00–14:00')), true)
  assert.equal(clash(slot('2026-12-04', '10:00–12:00'), slot('2026-12-04', '12:00–14:00')), false)
  assert.equal(clash(slot('2026-12-04', '10:00–14:00'), slot('2026-12-05', '10:00–14:00')), false)
  assert.equal(clash(slot('2026-12-04', '10:00–14:00'), slot('2026-12-04', '13:00')), true)
  assert.equal(clash(slot('2026-12-04', '10:00–14:00'), slot('2026-12-04', '')), false)

  const day = new Date('2026-12-04T00:00:00Z')
  const long = await pathWorkshop('a', { date: day, time: '10:00–14:00' })
  const inside = await pathWorkshop('b', { date: day, time: '12:00–14:00' })
  const after = await pathWorkshop('c', { date: day, time: '14:00–16:00' })
  assert((await choose(long)).ok)
  assert.equal((await choose(inside)).code, 'time_clash')
  assert.equal((await models.Workshop.findById(inside._id)).currentParticipants, 0)
  assert((await choose(after)).ok)
})
test('giving up a PATH choice frees the seat and the place', async () => {
  const { registration, pathWorkshop, choose } = await pathSetup()
  const [a, b, c] = await Promise.all(['a', 'b', 'c'].map(slug => pathWorkshop(slug)))
  assert((await choose(a)).ok)
  assert((await choose(b)).ok)
  assert.equal(await registration.cancelPathChoice('buyer', String(a._id)), true)
  assert.equal((await models.Workshop.findById(a._id)).currentParticipants, 0)
  assert.equal(await registration.cancelPathChoice('buyer', String(a._id)), false)
  assert((await choose(c)).ok)
  // A congress registration is not a PATH choice and stays untouched.
  const congress = await models.Workshop.create({ title: 'Congres', description: 'Test', wsType: 'workshop', maxParticipants: 5 })
  assert((await registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(congress._id) })).ok)
  assert.equal(await registration.cancelPathChoice('buyer', String(congress._id)), false)
  assert.equal((await models.Workshop.findById(congress._id)).currentParticipants, 1)
})
test('every registration and removal leaves a row in the history', async () => {
  const { registration, pathWorkshop, choose } = await pathSetup()
  const day = new Date('2026-12-04T00:00:00Z')
  const first = await pathWorkshop('a', { date: day, time: '10:00–14:00' })
  const overlapping = await pathWorkshop('b', { date: day, time: '12:00–14:00' })
  const history = async () => Array.from(
    await models.RegistrationLog.find({}).sort({ at: 1, _id: 1 }).lean(),
    row => [row.userId, row.workshopTitle, row.pathSlug, row.action, row.by],
  )

  assert((await choose(first)).ok)
  // A refused choice rolls back with its transaction and leaves nothing behind.
  assert.equal((await choose(overlapping)).code, 'time_clash')
  assert.deepEqual(await history(), [['buyer', 'PATH a', 'a', 'registered', 'participant']])

  assert.equal(await registration.cancelPathChoice('buyer', String(first._id)), true)
  assert.equal(await registration.cancelPathChoice('buyer', String(first._id)), false)
  assert((await registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(overlapping._id), adminOverride: true })).ok)
  assert.deepEqual(await history(), [
    ['buyer', 'PATH a', 'a', 'registered', 'participant'],
    ['buyer', 'PATH a', 'a', 'cancelled', 'participant'],
    ['buyer', 'PATH b', 'b', 'registered', 'admin'],
  ])

  // Registrations made before the history existed are copied once, with their own time.
  const old = await models.Registration.create({ userId: 'buyer', workshopId: String(first._id) })
  assert.equal(await registration.backfillRegistrationLog(), 1)
  assert.equal(await registration.backfillRegistrationLog(), 0)
  const copied = await models.RegistrationLog.findOne({ by: 'backfill' }).lean()
  assert.deepEqual([copied.workshopTitle, copied.action, copied.at.getTime()], ['PATH a', 'registered', old.createdAt.getTime()])
  assert.equal(await models.RegistrationLog.countDocuments(), 4)

  // Deleting a workshop is logged while its title can still be read.
  await registration.logRegistrationChanges([{ userId: 'buyer', workshopId: String(first._id), action: 'workshop_deleted', by: 'admin' }])
  await models.Workshop.deleteOne({ _id: first._id })
  assert.deepEqual((await history()).at(-1), ['buyer', 'PATH a', 'a', 'workshop_deleted', 'admin'])
})
test('publishing the PATH programme is repeatable and feeds the choice page', async () => {
  const registration = load('src/lib/registration.ts', { mongoose, '@/lib/mongodb': connection, '@/models': models })
  const project = load('src/lib/path-project.ts')
  const choice = load('src/lib/path-choice.ts', {
    '@/lib/mongodb': connection, '@/models': models, '@/lib/registration': registration,
    '@/lib/path-project': project, '@/lib/workshop-choice': load('src/lib/workshop-choice.ts'),
  })
  const total = project.pathWorkshops.length
  assert.equal(new Set(project.pathWorkshops.map(w => w.slug)).size, total)
  assert.deepEqual({ ...(await choice.syncPathWorkshops(12)) }, { created: total, total })
  // Every workshop is on the programme once, with a day and hours that make sense.
  assert.deepEqual(Array.from(project.pathWorkshops, w => w.number), Array.from({ length: total }, (_, i) => i + 1))
  assert(project.pathWorkshops.every(w => /^2026-12-0[45]$/.test(w.day) && w.start < w.end && w.location))
  assert.deepEqual(Array.from(project.pathProgramme, d => [d.label, d.workshops.length]), [['Vineri, 4 decembrie', 9], ['Sâmbătă, 5 decembrie', 10]])

  // Mini Knots & Sutures runs 10:00–14:00 on Friday, across three other workshops.
  const first = await models.Workshop.findOne({ pathSlug: 'sscr-knots-sutures' })
  assert.deepEqual([first.date.toISOString().slice(0, 10), first.time, first.location], ['2026-12-04', '10:00–14:00', 'UMFCD'])
  await models.Workshop.updateOne({ _id: first._id }, { $set: { maxParticipants: 3, time: '08:00' } })
  // A second run adds nothing, keeps the seats the organisers edited and
  // puts the programme's hours back.
  assert.deepEqual({ ...(await choice.syncPathWorkshops(12)) }, { created: 0, total })
  assert.deepEqual([(await models.Workshop.findById(first._id)).maxParticipants, (await models.Workshop.findById(first._id)).time], [3, '10:00–14:00'])

  let state = await choice.getPathChoiceState('buyer')
  assert.deepEqual([state.holdsTicket, state.limit, state.chosenCount], [false, 0, 0])
  await payFor(await product({ category: 'workshop', type: 'path', workshopAccess: true }))
  await payFor(await product({ category: 'workshop', type: 'addon', extraWorkshops: 1 }))
  assert((await registration.registerUserForWorkshop({ userId: 'buyer', workshopId: String(first._id), requireTicket: true, pathOnly: true })).ok)
  state = await choice.getPathChoiceState('buyer')
  assert.deepEqual([state.holdsTicket, state.limit, state.chosenCount], [true, 3, 1])
  const chosen = state.items.find(item => item.slug === first.pathSlug)
  assert.deepEqual([chosen.chosen, chosen.seats, chosen.seatsLeft, chosen.day, chosen.time], [true, 3, 2, '2026-12-04', '10:00–14:00'])
  assert.deepEqual(Array.from(state.items.filter(item => item.clashes), item => item.slug).sort(), ['epilepsia-dincolo-de-convulsii', 'explorare-oculara', 'victime-multiple'])
})
test('PATH choice opens with the settings and the announced date', async () => {
  const project = load('src/lib/path-project.ts')
  const choice = load('src/lib/path-choice.ts', {
    '@/lib/mongodb': connection, '@/models': models, '@/lib/registration': {},
    '@/lib/path-project': project, '@/lib/workshop-choice': load('src/lib/workshop-choice.ts'),
  })
  const opens = Date.parse(project.pathAudience.workshopChoiceOpensAt)
  const enabled = { globalRegistrationEnabled: true, registrationStartTime: null, registrationDeadline: null }
  assert.equal(choice.pathChoiceOpen(enabled, opens - 1, true), false)
  assert.equal(choice.pathChoiceOpen(enabled, opens, true), true)
  assert.equal(choice.pathChoiceOpen({ ...enabled, globalRegistrationEnabled: false }, opens, true), false)
  assert.equal(choice.pathChoiceOpen({ ...enabled, registrationDeadline: new Date(opens - 1000).toISOString() }, opens, true), false)
  // Only the local dev server may skip the date, never the settings.
  assert.equal(choice.pathChoiceOpen(enabled, opens - 1, false), true)
  assert.equal(choice.pathChoiceOpen({ ...enabled, globalRegistrationEnabled: false }, opens - 1, false), false)
})
test('a ticket that includes a third workshop lets its holder choose three', async () => {
  const { pathWorkshop, choose, registration } = await pathSetupFor({ extraWorkshops: 1 })
  const choice = load('src/lib/path-choice.ts', {
    '@/lib/mongodb': connection, '@/models': models, '@/lib/registration': registration,
    '@/lib/path-project': load('src/lib/path-project.ts'), '@/lib/workshop-choice': load('src/lib/workshop-choice.ts'),
  })
  const [a, b, c, d] = await Promise.all(['a', 'b', 'c', 'd'].map(slug => pathWorkshop(slug)))
  for (const w of [a, b, c]) assert((await choose(w)).ok)
  assert.equal((await choose(d)).code, 'user_limit')
  assert.equal((await choice.getPathChoiceState('buyer')).limit, 3)
})
test('the choice page announces the opening time only while it is ahead', async () => {
  const choice = load('src/lib/path-choice.ts', {
    '@/lib/mongodb': connection, '@/models': models, '@/lib/registration': {},
    '@/lib/path-project': load('src/lib/path-project.ts'), '@/lib/workshop-choice': load('src/lib/workshop-choice.ts'),
  })
  const start = '2026-11-30T20:00:00.000Z'
  assert.equal(choice.pathChoiceOpensAt({ registrationStartTime: start }, Date.parse(start) - 1), start)
  assert.equal(choice.pathChoiceOpensAt({ registrationStartTime: start }, Date.parse(start)), null)
  assert.equal(choice.pathChoiceOpensAt({ registrationStartTime: null }, 0), null)
})
