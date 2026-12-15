import mongoose from 'mongoose'
import type Stripe from 'stripe'
import connectDB from '@/lib/mongodb'
import { Payment, Counter, IssuedTicket, User } from '@/models'
import { PaymentAttempt, type PaymentAttemptRecord } from '@/models/PaymentAttempt'
import { releaseUnentitledRegistrations } from '@/lib/registration'

class FulfillmentAlreadyComplete extends Error {}

export class PermanentFulfillmentError extends Error {}

export async function fulfillPayment(intent: Stripe.PaymentIntent) {
  if (intent.currency !== 'ron') throw new PermanentFulfillmentError('Unsupported payment currency')
  if (intent.status !== 'succeeded' || intent.amount_received !== intent.amount) throw new PermanentFulfillmentError('Unexpected payment state')
  const meta = intent.metadata ?? {}
  const quantity = Number(meta.quantity || '1')
  if (!meta.clerkId || !meta.ticketId || !meta.ticketType || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) throw new PermanentFulfillmentError('Missing payment metadata')
  if (meta.attemptId && !mongoose.isValidObjectId(meta.attemptId)) throw new PermanentFulfillmentError('Payment metadata does not match checkout attempt')
  // An add-on bought in the same payment gets its own payment record, so the
  // ticket keeps its own price and the add-on rules see a separate purchase.
  const addOnAmount = meta.addOnTicketId ? Number(meta.addOnAmount) : 0
  if (meta.addOnTicketId && (!mongoose.isValidObjectId(meta.addOnTicketId) || !meta.addOnTicketType || !meta.attemptId
    || !Number.isSafeInteger(addOnAmount) || addOnAmount < 1 || addOnAmount >= intent.amount)) throw new PermanentFulfillmentError('Missing payment metadata')
  const baseAmount = intent.amount - addOnAmount
  await connectDB()
  // Read-only replay fast path. The transaction below still rechecks concurrent
  // first deliveries; all purchase attributes must match this completed record.
  if (await Payment.exists({
    stripeSessionId: intent.id, clerkId: meta.clerkId, amount: baseAmount,
    quantity, ticketId: meta.ticketId, ticketType: meta.ticketType,
    ticketCategory: meta.ticketCategory === 'ball' ? 'ball' : 'workshop',
    $or: [{ fulfillmentComplete: true }, { status: 'refunded' }],
  })) return
  let transactionAttempt = 0
  try {
    await mongoose.connection.transaction(async session => {
      // Concurrent issuances share a sequence. Avoid immediate retry storms.
      if (transactionAttempt++ > 0) {
        const ceiling = Math.min(1000, 50 * 2 ** Math.min(transactionAttempt, 5))
        await new Promise<void>(resolve => setTimeout(resolve, Math.random() * ceiling))
      }
      // Claim the shared sequence first: contending transactions retry before
      // reading/writing user, payment and ticket documents. The block remains
      // inside the transaction, so failures and duplicate deliveries roll it back.
      const sequence = await Counter.findOneAndUpdate(
        { _id: 'issuedTicket' }, { $inc: { seq: quantity } },
        { new: true, upsert: true, session },
      )
      const firstNumber = sequence!.seq - quantity + 1
      const owner = await User.findOneAndUpdate({ clerkId: meta.clerkId }, { $inc: { paymentRevision: 1 } }, { session, new: true })
      if (!owner) throw new PermanentFulfillmentError('Ticket owner not found')
      const attempt = meta.attemptId
        ? await PaymentAttempt.findById(meta.attemptId).session(session).lean() as PaymentAttemptRecord | null
        : null
      if (meta.attemptId && attempt?.status === 'cancelled') {
        throw new PermanentFulfillmentError('Checkout attempt was cancelled before fulfillment')
      }
      if (meta.attemptId && (!attempt || attempt.clerkId !== meta.clerkId || attempt.ticketId !== meta.ticketId || attempt.ticketType !== meta.ticketType || attempt.quantity !== quantity || attempt.amount !== intent.amount || attempt.category !== meta.ticketCategory || (attempt.stripePaymentIntentId && attempt.stripePaymentIntentId !== intent.id)
        || (attempt.addOnTicketId ?? '') !== (meta.addOnTicketId ?? '') || (attempt.addOnAmount ?? 0) !== addOnAmount)) {
        throw new PermanentFulfillmentError('Payment metadata does not match checkout attempt')
      }
      let payment = await Payment.findOne({ stripeSessionId: intent.id }).session(session)
      if (payment?.fulfillmentComplete || payment?.status === 'refunded') throw new FulfillmentAlreadyComplete()
      if (payment && (payment.clerkId !== meta.clerkId || payment.amount !== baseAmount)) throw new Error('Conflicting payment record')
      if (!payment) {
        const records = await Payment.create([{
          clerkId: meta.clerkId, stripeSessionId: intent.id, stripePaymentIntentId: intent.id,
          ticketId: meta.ticketId, ticketType: meta.ticketType,
          ticketCategory: meta.ticketCategory === 'ball' ? 'ball' : 'workshop', quantity,
          amount: baseAmount, currency: 'RON', status: 'completed',
          metadata: { ticketTitle: meta.ticketTitle || meta.ticketType },
        }], { session })
        payment = records[0]
      }
      const paymentId = String(payment._id)
      // Supports retrying historical partial fulfillment as well as new payments.
      const issued = await IssuedTicket.countDocuments({ paymentId }).session(session)
      if (issued > quantity) throw new Error('Existing ticket count requires reconciliation')
      // Historical partial fulfillment needs only the still-missing numbers.
      if (issued > 0) await Counter.updateOne({ _id: 'issuedTicket' }, { $inc: { seq: -issued } }, { session })
      for (let i = issued; i < quantity; i++) {
        await IssuedTicket.create([{
          ticketNumber: firstNumber + i - issued, clerkId: meta.clerkId, paymentId,
          ticketTypeId: meta.ticketId, ticketTitle: meta.ticketTitle || meta.ticketType,
          ticketType: meta.ticketType, category: meta.ticketCategory === 'ball' ? 'ball' : 'workshop',
          pricePerTicket: Math.floor(baseAmount / quantity) + (i < baseAmount % quantity ? 1 : 0), currency: 'RON',
        }], { session })
      }
      if (meta.addOnTicketId) {
        // No ticket number: the add-on is not an entry ticket, it only adds
        // workshop places while the ticket above stands.
        const addOnSessionId = intent.id + ':addon'
        if (!(await Payment.exists({ stripeSessionId: addOnSessionId }).session(session))) {
          await Payment.create([{
            clerkId: meta.clerkId, stripeSessionId: addOnSessionId, stripePaymentIntentId: intent.id,
            ticketId: meta.addOnTicketId, ticketType: meta.addOnTicketType, ticketCategory: 'workshop', quantity: 1,
            amount: addOnAmount, currency: 'RON', status: 'completed', fulfillmentComplete: true,
            metadata: { ticketTitle: meta.addOnTicketTitle || meta.addOnTicketType, bundledWithPayment: paymentId },
          }], { session })
        }
      }
      payment.status = 'completed'
      payment.fulfillmentComplete = true
      await payment.save({ session })
      if (attempt) await PaymentAttempt.updateOne({ _id: attempt._id }, { $set: { status: 'completed', stripePaymentIntentId: intent.id } }, { session })
    })
  } catch (error) {
    if (!(error instanceof FulfillmentAlreadyComplete)) throw error
  }
}

export async function refundPayment(paymentIntentId: string): Promise<{ refunded: boolean; count?: number }> {
  await connectDB()
  let result: { refunded: boolean; count?: number } = { refunded: false }
  const session = await mongoose.startSession()
  try {
    await session.withTransaction(async () => {
      const payments = await Payment.find({
        $or: [
          { stripePaymentIntentId: paymentIntentId },
          { stripeSessionId: paymentIntentId },
          { stripeSessionId: `${paymentIntentId}:addon` },
        ],
      }).session(session)
      if (payments.length === 0) {
        // The refund can arrive before fulfillment ever ran (a failed webhook
        // followed by a refund in the dashboard). Cancelling the attempt makes a
        // later fulfillment refuse to issue tickets for money already returned.
        await PaymentAttempt.updateMany(
          { stripePaymentIntentId: paymentIntentId },
          { $set: { status: 'cancelled' } },
          { session },
        )
        result = { refunded: false }
        return
      }
      const paymentIds = payments.map(p => String(p._id))
      await Payment.updateMany(
        { _id: { $in: payments.map(p => p._id) } },
        { $set: { status: 'refunded' } },
        { session },
      )
      await IssuedTicket.updateMany(
        { paymentId: { $in: paymentIds } },
        { $set: { status: 'cancelled' } },
        { session },
      )
      await PaymentAttempt.updateMany(
        { stripePaymentIntentId: paymentIntentId },
        { $set: { status: 'cancelled' } },
        { session },
      )
      // Workshop seats belong to paying holders: give back the places this
      // refund took away, in the same transaction as the refund itself.
      for (const clerkId of new Set(payments.map(p => p.clerkId))) {
        const released = await releaseUnentitledRegistrations(clerkId, session)
        if (released.length > 0) console.warn(`Refund released ${released.length} workshop registration(s): ${released.join(', ')}`)
      }
      result = { refunded: true, count: payments.length }
    })
  } finally {
    await session.endSession()
  }
  return result
}
