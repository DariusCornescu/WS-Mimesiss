import assert from 'node:assert/strict'
import test from 'node:test'
import mongoose from 'mongoose'
import crypto from 'node:crypto'
import Stripe from 'stripe'
import { load } from './helpers/load-ts.mjs'
const response = { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200, headers: options?.headers }) } }
const security = load('src/lib/request-security.ts', { mongoose, 'node:crypto': crypto, 'next/server': response, '@/lib/mongodb': { default: async () => {}, __esModule: true } })
const { purchasePolicy, limitedOffer, offerAllows } = load('src/lib/payment-policy.ts', { '@/lib/request-security': security })
const settings = { paymentsEnabled: true, eventMode: 'ball', ballMaxTicketsPerUser: 2 }
const ticket = { enabled: true, category: 'ball', price: 15.25 }
function jsonRequest(body, headers = {}) { return new Request('https://asmm.ro/api/test', { method: 'POST', body, headers: { origin: 'https://asmm.ro', 'content-type': 'application/json', ...headers } }) }
test('same-origin writes reject missing, null and unrelated origins', () => {
  security.requireSameOrigin(jsonRequest('{}'))
  for (const origin of ['', 'null', 'https://evil.example']) assert.throws(() => security.requireSameOrigin(jsonRequest('{}', { origin })), e => e.status === 403)
})
test('bounded JSON rejects oversized bodies, wrong content type and malformed input', async () => {
  assert.equal((await security.readSmallJson(jsonRequest('{"a":1}'))).a, 1)
  await assert.rejects(security.readSmallJson(jsonRequest('x'.repeat(8193))), e => e.status === 413)
  await assert.rejects(security.readSmallJson(jsonRequest('{')), e => e.status === 400)
  await assert.rejects(security.readSmallJson(jsonRequest('{}', { 'content-type': 'text/plain' })), e => e.status === 415)
})
test('payment policy rejects stopped sales, unavailable products and wrong event', () => {
  assert.equal(purchasePolicy(ticket, 2, settings, 0), 3050)
  for (const [t, s] of [[{ ...ticket, enabled: false }, settings], [ticket, { ...settings, paymentsEnabled: false }], [ticket, { ...settings, eventMode: 'workshops' }]]) assert.throws(() => purchasePolicy(t, 1, s, 0), e => e.status === 403)
})
test('a limited offer replaces the workshop tickets only inside its window', () => {
  const offer = { offerTicketId: 'happy', offerStartsAt: '2026-11-28T20:00:00.000Z', offerEndsAt: '2026-11-28T21:00:00.000Z' }
  const at = iso => Date.parse(iso)
  // Inside: only the offer ticket. The end is exclusive.
  assert.deepEqual([offerAllows('happy', offer, at('2026-11-28T20:00:00Z')), offerAllows('path', offer, at('2026-11-28T20:59:59Z'))], [true, false])
  for (const outside of ['2026-11-28T19:59:59Z', '2026-11-28T21:00:00Z']) {
    assert.deepEqual([offerAllows('happy', offer, at(outside)), offerAllows('path', offer, at(outside))], [false, true])
  }
  // An incomplete or inverted offer changes nothing.
  for (const broken of [{ ...offer, offerEndsAt: null }, { ...offer, offerTicketId: null }, { ...offer, offerEndsAt: offer.offerStartsAt }]) {
    assert.equal(limitedOffer(broken), null)
    assert.equal(offerAllows('happy', broken, at('2026-11-28T20:30:00Z')), true)
  }
  const workshopSettings = { paymentsEnabled: true, eventMode: 'workshops', ...offer }
  const workshopTicket = { enabled: true, category: 'workshop', price: 50 }
  assert.equal(purchasePolicy({ ...workshopTicket, _id: 'happy' }, 1, workshopSettings, 0, at('2026-11-28T20:30:00Z')), 5000)
  assert.throws(() => purchasePolicy({ ...workshopTicket, _id: 'path' }, 1, workshopSettings, 0, at('2026-11-28T20:30:00Z')), e => e.code === 'offer_window')
  assert.throws(() => purchasePolicy({ ...workshopTicket, _id: 'happy' }, 1, workshopSettings, 0, at('2026-11-28T21:00:00Z')), e => e.code === 'offer_window')
})
test('purchase limits, sale dates and invalid amounts are checked on server', () => {
  for (const quantity of [0, -1, 1.5, 51, NaN]) assert.throws(() => purchasePolicy(ticket, quantity, settings, 0))
  assert.throws(() => purchasePolicy(ticket, 2, settings, 1))
  assert.throws(() => purchasePolicy({ ...ticket, category: 'workshop' }, 2, { ...settings, eventMode: 'workshops' }, 0))
  assert.throws(() => purchasePolicy(ticket, 1, { ...settings, ballTicketAvailableFrom: '2030-01-01' }, 0, 0))
  assert.throws(() => purchasePolicy(ticket, 1, { ...settings, ballTicketAvailableTo: '2020-01-01' }, 0))
  for (const price of [-1, 0, NaN, Infinity, 1000000000]) assert.throws(() => purchasePolicy({ ...ticket, price }, 1, settings, 0))
})
test('payment endpoint blocks anonymous callers, cross-origin requests and forged input', async () => {
  let calls = 0
  let account = null
  const { POST } = load('src/app/api/payments/create-payment-intent/route.ts', {
    '@clerk/nextjs/server': { currentUser: async () => account }, 'next/server': response,
    '@/lib/request-security': { ...security, limitRequests: async () => {} },
    '@/lib/validation': load('src/lib/validation.ts', { zod: await import('zod') }),
    '@/lib/payment-attempts': { reservePayment: async () => { calls++; return {} }, intentForAttempt: async () => ({ status: 'requires_payment_method', client_secret: 'test' }) },
  })
  assert.equal((await POST(jsonRequest('{}'))).status, 401)
  account = { id: 'buyer' }
  assert.equal((await POST(jsonRequest('{}', { origin: 'https://other.example' }))).status, 403)
  assert.equal((await POST(jsonRequest('{"ticketId":{"$ne":null},"quantity":-5}'))).status, 400)
  assert.equal(calls, 0)
})
class PermanentFulfillmentError extends Error {}
const fulfillmentStub = { PermanentFulfillmentError, refundPayment: async () => {} }
function loadWebhook(dependencies) {
  return load('src/app/api/payments/webhook/route.ts', {
    'next/server': response,
    '@/lib/mongodb': { default: async () => {}, __esModule: true },
    '@/models/PaymentAttempt': { PaymentAttempt: { updateMany: async () => ({}) } },
    ...dependencies,
  })
}
function signedWebhookRequest() {
  return new Request('https://asmm.ro/api/payments/webhook', { method: 'POST', headers: { 'stripe-signature': 'fixture' }, body: '{}' })
}
test('webhook verifies real Stripe signatures and refuses altered or wrong-environment events', async () => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_localfixture'
  const stripe = new Stripe('sk_test_localfixture')
  const secret = 'whsec_localfixture'
  const calls = []
  const { POST } = loadWebhook({
    '@/lib/stripe': { constructEvent: (body, sig) => stripe.webhooks.constructEvent(body, sig, secret) },
    '@/lib/payment-fulfillment': { ...fulfillmentStub, fulfillPayment: async intent => { calls.push(intent.id) } },
  })
  function webhook(live = false, tamper = false) {
    const payload = JSON.stringify({ id: 'evt_fixture', type: 'payment_intent.succeeded', livemode: live, data: { object: { id: 'pi_fixture' } } })
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret })
    return new Request('https://asmm.ro/api/payments/webhook', { method: 'POST', headers: { 'stripe-signature': signature }, body: tamper ? payload + ' ' : payload })
  }
  assert.equal((await POST(new Request('https://asmm.ro/api/payments/webhook', { method: 'POST', body: '{}' }))).status, 400)
  assert.equal((await POST(webhook(false, true))).status, 400)
  assert.equal((await POST(webhook(true))).status, 400)
  assert.equal((await POST(webhook())).status, 200)
  assert.equal(calls.length, 1)
  for (const prefix of ['rk_test_', 'sk_live_', 'rk_live_']) {
    process.env.STRIPE_SECRET_KEY = prefix + 'localfixture'
    const live = prefix.includes('_live_')
    assert.equal((await POST(webhook(live))).status, 200)
    assert.equal((await POST(webhook(!live))).status, 400)
  }
  process.env.STRIPE_SECRET_KEY = ''
  assert.equal((await POST(webhook())).status, 400)
})
test('only a full refund or a lost dispute voids the tickets', async () => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_fixture'
  let event
  const refunds = []
  const { POST } = loadWebhook({
    '@/lib/stripe': { constructEvent: () => event },
    '@/lib/payment-fulfillment': { ...fulfillmentStub, refundPayment: async id => { refunds.push(id) } },
  })
  const send = (type, object) => {
    event = { id: 'evt_' + type, livemode: false, type, data: { object } }
    return POST(signedWebhookRequest())
  }
  assert.equal((await send('charge.refunded', { payment_intent: 'pi_partial', refunded: false, amount_refunded: 2000 })).status, 200)
  assert.equal((await send('charge.dispute.created', { payment_intent: 'pi_disputed', status: 'needs_response' })).status, 200)
  assert.equal((await send('charge.dispute.closed', { payment_intent: 'pi_won', status: 'won' })).status, 200)
  assert.deepEqual(refunds, [])
  await send('charge.refunded', { payment_intent: { id: 'pi_full' }, refunded: true, amount_refunded: 5000 })
  await send('charge.dispute.closed', { payment_intent: 'pi_lost', status: 'lost' })
  assert.deepEqual(refunds, ['pi_full', 'pi_lost'])
})
test('failed fulfillment asks Stripe to retry instead of acknowledging success', async () => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_fixture'
  const { POST } = loadWebhook({
    '@/lib/stripe': { constructEvent: () => ({ livemode: false, type: 'payment_intent.succeeded', data: { object: {} } }) },
    '@/lib/payment-fulfillment': { ...fulfillmentStub, fulfillPayment: async () => { throw Error('DB offline') } },
  })
  assert.equal((await POST(signedWebhookRequest())).status, 500)
})
test('only payment intents without ticket metadata are acknowledged when fulfillment refuses them', async () => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_fixture'
  let metadata = {}
  const { POST } = loadWebhook({
    '@/lib/stripe': { constructEvent: () => ({ livemode: false, type: 'payment_intent.succeeded', data: { object: { metadata } } }) },
    '@/lib/payment-fulfillment': { ...fulfillmentStub, fulfillPayment: async () => { throw new PermanentFulfillmentError('Unsupported payment currency') } },
  })
  assert.equal((await POST(signedWebhookRequest())).status, 200)
  metadata = { attemptId: 'attempt_fixture' }
  assert.equal((await POST(signedWebhookRequest())).status, 500)
})
test('participant A cannot retrieve participant B profile', async () => {
  let dbCalls = 0
  const { GET } = load('src/app/api/users/[clerkId]/route.ts', {
    'next/server': response, '@clerk/nextjs/server': { currentUser: async () => ({ id: 'A' }) },
    '@/lib/mongodb': { default: async () => { dbCalls++ }, __esModule: true }, '@/models': {},
  })
  assert.equal((await GET(null, { params: Promise.resolve({ clerkId: 'B' }) })).status, 403)
  assert.equal(dbCalls, 0)
})

test('CSV exports cannot turn participant names into spreadsheet formulas', () => {
  const { escapeCsvCell } = load('src/lib/csv.ts')
  for (const name of ['=1+1', '+SUM(1,2)', '@SUM(A1)', '-1+2', '  =1+1']) assert.ok(escapeCsvCell(name).startsWith('"' + "'"))
  assert.equal(escapeCsvCell('Ana "Test"'), '"Ana ""Test"""')
})

class FakeAuthError extends Error { constructor(status) { super('auth'); this.status = status } }
function staffAuth(role) {
  return {
    requireRole: async (...roles) => {
      if (!role) throw new FakeAuthError(401)
      if (!roles.includes(role)) throw new FakeAuthError(403)
      return { clerkId: 'staff_' + role, role }
    },
    toAuthResponse: error => error instanceof FakeAuthError ? { body: { error: 'auth' }, status: error.status } : null,
  }
}
const validation = load('src/lib/validation.ts', { zod: await import('zod') })
const registrationId = '64b7f0c2a1b2c3d4e5f60718'

test('moderators cannot revoke attendance, and the path user must own the registration', async () => {
  const updates = []
  const loadPatch = role => load('src/app/api/admin/attendance/[userId]/route.ts', {
    'next/server': response, '@/lib/auth': staffAuth(role), '@/lib/validation': validation,
    '@/lib/mongodb': { default: async () => ({ connection: { readyState: 1 } }), __esModule: true },
    '@/models': { Registration: { findOneAndUpdate: async (filter, update) => { updates.push({ filter, update }); return filter.userId === 'user_A' ? { _id: filter._id } : null } } },
  }).PATCH
  const request = confirmed => ({ json: async () => ({ registrationId, confirmed }) })
  const params = userId => ({ params: Promise.resolve({ userId }) })

  assert.equal((await loadPatch('moderator')(request(false), params('user_A'))).status, 403)
  assert.equal(updates.length, 0)
  assert.equal((await loadPatch('moderator')(request(true), params('user_A'))).status, 200)
  assert.deepEqual(JSON.parse(JSON.stringify(updates[0].filter)), { _id: registrationId, userId: 'user_A' })
  // The registration belongs to A while the request names B: nothing matches.
  assert.equal((await loadPatch('admin')(request(false), params('user_B'))).status, 404)
  assert.equal((await loadPatch('admin')(request(false), params('user_A'))).status, 200)
})

test('attendee lookup is staff only, escapes the query and returns minimal fields', async () => {
  let userQuery = null
  const users = [{ clerkId: 'user_1', firstName: 'Ana', lastName: 'Popescu', email: 'ana@example.com' }]
  const loadGet = role => load('src/app/api/admin/attendance/lookup/route.ts', {
    'next/server': response, '@/lib/auth': staffAuth(role),
    '@/lib/mongodb': { default: async () => {}, __esModule: true },
    '@/lib/request-security': { limitRequests: async () => {}, requestErrorResponse: () => null },
    '@/models': {
      Registration: { distinct: async () => ['user_1'] },
      User: { find: filter => { userQuery = filter; const chain = { select: () => chain, limit: () => chain, lean: async () => users }; return chain } },
    },
  }).GET
  const request = q => ({ nextUrl: new URL('https://asmm.ro/api/admin/attendance/lookup?q=' + encodeURIComponent(q)), headers: new Headers() })

  assert.equal((await loadGet(null)(request('ana pop'))).status, 401)
  assert.equal((await loadGet('user')(request('ana pop'))).status, 403)
  assert.equal((await loadGet('moderator')(request('an'))).status, 400)
  assert.equal(userQuery, null)

  const result = await loadGet('moderator')(request('ana .*'))
  assert.equal(result.status, 200)
  assert.deepEqual(JSON.parse(JSON.stringify(result.body)), { results: [{ id: 'user_1', name: 'Ana Popescu', email: 'ana@example.com' }] })
  assert.deepEqual(JSON.parse(JSON.stringify(userQuery.clerkId)), { $in: ['user_1'] })
  assert.equal(userQuery.$and[1].$or[0].firstName.source, '\\.\\*')
})

test('undoing the last entry clears the recorded validation', async () => {
  const calls = []
  const doc = { _id: registrationId, status: 'used', entriesUsed: 1, usedAt: new Date(), usedBy: 'staff_admin' }
  const { PATCH } = load('src/app/api/admin/tickets/status/route.ts', {
    'next/server': response, '@/lib/auth': staffAuth('admin'), '@/lib/validation': validation,
    '@/lib/ticket-entries': load('src/lib/ticket-entries.ts'),
    '@/lib/ticket-entitlements': { workshopsForTickets: async () => new Map() },
    '@/models': { IssuedTicket: {
      findById: () => ({ lean: async () => ({ ...doc }) }),
      findOneAndUpdate: async (filter, update) => {
        calls.push({ filter, update })
        if (update.$inc) { doc.entriesUsed += update.$inc.entriesUsed; doc.status = 'active' }
        if (update.$unset) { delete doc.usedAt; delete doc.usedBy }
        return { ...doc }
      },
    } },
  })
  const res = await PATCH({ json: async () => ({ ticketId: registrationId, status: 'active' }) })
  assert.equal(res.status, 200)
  assert.deepEqual(JSON.parse(JSON.stringify(calls[1])), { filter: { _id: registrationId, entriesUsed: 0 }, update: { $unset: { usedAt: 1, usedBy: 1 } } })
  assert.equal(res.body.ticket.usedAt, undefined)
})
