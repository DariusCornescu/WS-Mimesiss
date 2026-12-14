import { NextRequest, NextResponse } from 'next/server'
import { requireRole, toAuthResponse } from '@/lib/auth'
import connectDB from '@/lib/mongodb'
import { Payment, IssuedTicket, Registration, Ticket } from '@/models'
import { objectId } from '@/lib/validation'

export async function DELETE(req: NextRequest) {
  try {
    await requireRole('admin')
    await connectDB()

    const { paymentId } = await req.json()

    if (!objectId.safeParse(paymentId).success) {
      return NextResponse.json({ error: 'Identificator de plată invalid.' }, { status: 400 })
    }

    // Find and delete the payment
    const payment = await Payment.findById(paymentId)

    if (!payment) {
      return NextResponse.json({ error: 'Plata nu a fost găsită. Reîncarcă pagina.' }, { status: 404 })
    }

    // Keep provider-backed records so later webhook retries cannot resurrect
    // deleted tickets. Refunds require a separate, auditable Stripe workflow.
    const isStripePayment =
      (payment.stripePaymentIntentId && !payment.stripePaymentIntentId.startsWith('manual_')) ||
      (payment.stripeSessionId && !payment.stripeSessionId.startsWith('manual_'))
    if (isStripePayment) {
      return NextResponse.json({ error: 'Plățile Stripe nu pot fi șterse. Folosește procedura de rambursare și anulare a biletelor.' }, { status: 409 })
    }

    const paymentKey = String(payment._id)

    // A ticket already scanned at the door is attendance history.
    const scanned = await IssuedTicket.exists({
      paymentId: paymentKey,
      $or: [{ entriesUsed: { $gt: 0 } }, { status: 'used' }],
    })
    if (scanned) {
      return NextResponse.json({ error: 'Biletele acestei plăți au fost deja scanate la intrare, așa că plata nu mai poate fi ștearsă.' }, { status: 409 })
    }

    // Workshop seats taken on the strength of this ticket would be left
    // without one; the admin releases them deliberately first.
    const product = payment.ticketId
      ? await Ticket.findById(payment.ticketId).select('workshopAccess extraWorkshops').lean()
      : null
    if (product && (product.workshopAccess || (product.extraWorkshops ?? 0) > 0)) {
      const registrations = await Registration.countDocuments({ userId: payment.clerkId })
      if (registrations > 0) {
        return NextResponse.json({
          error: `Participantul are ${registrations === 1 ? 'o înscriere' : `${registrations} înscrieri`} la workshopuri care pot depinde de acest bilet. Elimină mai întâi înscrierile din pagina workshop-urilor, apoi șterge plata.`,
        }, { status: 409 })
      }
    }

    // Cancel rather than delete the issued tickets so their numbers and
    // history stay on record, then remove the payment.
    await IssuedTicket.updateMany({ paymentId: paymentKey }, { $set: { status: 'cancelled' } })
    await Payment.findByIdAndDelete(payment._id)

    return NextResponse.json({
      success: true,
      message: 'Plata a fost ștearsă, iar biletele ei au fost anulate.'
    })

  } catch (error) {
    const authResponse = toAuthResponse(error)
    if (authResponse) {
      return authResponse
    }

    console.error('Error deleting payment:', error)
    return NextResponse.json(
      { error: 'Plata nu a putut fi ștearsă. Încearcă din nou.' },
      { status: 500 }
    )
  }
}
