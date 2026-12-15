import { NextResponse } from 'next/server'
import type Stripe from 'stripe'
import connectDB from '@/lib/mongodb'
import { PaymentAttempt } from '@/models/PaymentAttempt'
import { constructEvent } from '@/lib/stripe'
import { fulfillPayment, PermanentFulfillmentError, refundPayment } from '@/lib/payment-fulfillment'

export const runtime = 'nodejs'

function intentIdOf(value: string | Stripe.PaymentIntent | null | undefined) {
  return typeof value === 'string' ? value : value?.id
}

export async function POST(request: Request) {
  const signature = request.headers.get('stripe-signature')
  if (!signature) return NextResponse.json({ error: 'No signature' }, { status: 400 })
  let event: Stripe.Event
  try { event = constructEvent(await request.text(), signature) }
  catch { return NextResponse.json({ error: 'Invalid signature' }, { status: 400 }) }
  const keyMode = /^(?:sk|rk)_(test|live)_/.exec(process.env.STRIPE_SECRET_KEY ?? '')?.[1]
  if (!keyMode || event.livemode !== (keyMode === 'live')) {
    return NextResponse.json({ error: 'Wrong payment environment' }, { status: 400 })
  }
  try {
    if (event.type === 'payment_intent.succeeded') {
      const intent = event.data.object as Stripe.PaymentIntent
      try {
        await fulfillPayment(intent)
      } catch (error) {
        if (error instanceof PermanentFulfillmentError && !intent.metadata?.attemptId && !intent.metadata?.ticketId) {
          console.warn('Ignoring external payment intent without ticket metadata', {
            eventId: event.id,
            message: error.message,
          })
          return NextResponse.json({ received: true, ignored: true })
        }
        throw error
      }
    } else if (event.type === 'charge.refunded') {
      const charge = event.data.object as Stripe.Charge
      const paymentIntentId = intentIdOf(charge.payment_intent)
      // Stripe also sends this event for partial refunds (a goodwill refund or
      // the add-on alone). Only a full refund voids the tickets.
      if (paymentIntentId && charge.refunded) {
        await refundPayment(paymentIntentId)
      } else if (paymentIntentId) {
        console.warn('Partial refund left tickets in place', {
          eventId: event.id,
          paymentIntentId,
          amountRefunded: charge.amount_refunded,
        })
      }
    } else if (event.type === 'charge.dispute.created') {
      // Disputes often start as inquiries and can be won, so tickets stay valid
      // until the dispute is lost.
      const dispute = event.data.object as Stripe.Dispute
      console.warn('Payment disputed; tickets stay valid until the dispute closes', {
        eventId: event.id,
        paymentIntentId: intentIdOf(dispute.payment_intent),
        status: dispute.status,
      })
    } else if (event.type === 'charge.dispute.closed') {
      const dispute = event.data.object as Stripe.Dispute
      const paymentIntentId = intentIdOf(dispute.payment_intent)
      if (paymentIntentId && dispute.status === 'lost') {
        await refundPayment(paymentIntentId)
      }
    } else if (event.type === 'payment_intent.canceled') {
      const intent = event.data.object as Stripe.PaymentIntent
      await connectDB()
      await PaymentAttempt.updateMany(
        { stripePaymentIntentId: intent.id, status: 'pending' },
        { $set: { status: 'cancelled' } },
      )
    }
    return NextResponse.json({ received: true })
  } catch (error) {
    // Non-2xx asks Stripe to retry. No success until the transaction commits.
    console.error('Payment fulfillment failed', {
      eventId: event.id,
      message: error instanceof Error ? error.message : 'Unknown error',
    })
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 })
  }
}
