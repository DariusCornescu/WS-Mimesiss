import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import connectDB from '@/lib/mongodb'
import { IssuedTicket, Payment } from '@/models'
import { PaymentAttempt } from '@/models/PaymentAttempt'
import PaymentStatusRefresh from '@/components/payments/PaymentStatusRefresh'
import PaymentResult from '@/components/payments/PaymentResult'
import PaymentShell from '@/components/payments/PaymentShell'
import { fulfillPayment } from '@/lib/payment-fulfillment'
import { getAppSettings } from '@/lib/settings'
import { getActiveEdition } from '@/lib/editions'
import { stripe } from '@/lib/stripe'
import { workshopChoiceOpen } from '@/lib/workshop-choice'
import { loginUrl } from '@/lib/return-to'
import { MAX_WORKSHOPS_PER_USER, workshopEntitlements } from '@/lib/registration'

type SearchParams = Promise<{ payment_intent?: string | string[] }>

export default async function PaymentSuccessPage({ searchParams }: { searchParams: SearchParams }) {
  const { userId } = await auth()
  const value = (await searchParams).payment_intent
  const paymentIntentId = typeof value === 'string' && /^pi_[a-zA-Z0-9]+$/.test(value) ? value : null
  // A bank app can return to a browser without the session: keep the payment
  // reference through sign-in so the confirmation resumes afterwards.
  if (!userId) redirect(loginUrl(paymentIntentId ? `/payment/success?payment_intent=${paymentIntentId}` : '/payment/success'))
  let state: 'complete' | 'pending' | 'failed' | 'unverified' = 'unverified'
  let workshopTicket = false
  let withAddOn = false
  let extraWorkshops = 0
  let ticketNumbers: string[] = []

  if (paymentIntentId) {
    await connectDB()
    let payment = await Payment.findOne({
      clerkId: userId,
      stripePaymentIntentId: paymentIntentId,
      // The add-on record shares the payment intent; the ticket is the other one.
      stripeSessionId: { $ne: paymentIntentId + ':addon' },
      status: 'completed',
      fulfillmentComplete: true,
    }).select('_id ticketCategory').lean()

    if (!payment && process.env.STRIPE_SECRET_KEY) {
      try {
        const intent = await stripe.paymentIntents.retrieve(paymentIntentId)
        if (intent.metadata?.clerkId === userId) {
          if (intent.status === 'succeeded') {
            await fulfillPayment(intent)
            payment = await Payment.findOne({
              clerkId: userId,
              stripePaymentIntentId: paymentIntentId,
              stripeSessionId: { $ne: paymentIntentId + ':addon' },
              status: 'completed',
              fulfillmentComplete: true,
            }).select('_id ticketCategory').lean()
          } else if (intent.status === 'requires_payment_method' || intent.status === 'canceled') {
            state = 'failed'
          }
        }
      } catch {
        // Fall back to database attempt status if Stripe lookup or fulfillment fails
      }
    }

    if (payment) {
      state = 'complete'
      workshopTicket = payment.ticketCategory !== 'ball'
      withAddOn = Boolean(await Payment.exists({ clerkId: userId, stripeSessionId: paymentIntentId + ':addon', status: 'completed' }))
      // The same count registration enforces, so the promise here matches it.
      if (withAddOn) extraWorkshops = (await workshopEntitlements([userId])).get(userId)?.extraPlaces ?? 0
      // The numbers the door staff will see, so the buyer can note them now.
      const issued = await IssuedTicket.find({ clerkId: userId, paymentId: String(payment._id), status: { $ne: 'cancelled' } })
        .sort({ ticketNumber: 1 })
        .select('ticketNumber')
        .lean()
      ticketNumbers = issued.map(ticket => String(ticket.ticketNumber).padStart(4, '0'))
    }
    else if (state !== 'failed') {
      const attempt = await PaymentAttempt.findOne({
        clerkId: userId,
        stripePaymentIntentId: paymentIntentId,
        status: 'pending',
      }).select('_id').lean()
      if (attempt) state = 'pending'
    }
  }

  const choiceOpen = workshopTicket && workshopChoiceOpen(await getAppSettings(), Boolean(await getActiveEdition()))
  const workshopNote = !workshopTicket
    ? 'Îl poți deschide oricând din secțiunea „Biletele mele”.'
    : (extraWorkshops > 0 ? `Ai inclus și ${extraWorkshops === 1 ? 'un workshop' : `${extraWorkshops} workshopuri`} în plus, deci vei putea alege ${MAX_WORKSHOPS_PER_USER + extraWorkshops} workshopuri. ` : '')
      + (choiceOpen
        ? 'Îți poți alege workshopurile acum.'
        : 'Vei putea alege workshopurile în curând. Te anunțăm când se deschide alegerea.')

  const walletLabel = ticketNumbers.length > 1 ? 'Deschide biletele' : 'Deschide biletul'

  return (
    <PaymentShell
      layout="centered"
      eyebrow="ASMM · Starea plății"
      title={state === 'complete' ? 'Gata, ai bilet' : 'Confirmarea biletului'}
      description={state === 'complete'
        ? 'Arată biletul din cont la intrare. Codul QR este acolo, oricând.'
        : 'Verificăm plata și îți arătăm starea biletului asociat contului tău.'}
    >
      {state === 'complete' ? (
        <PaymentResult
          variant="success"
          title="Biletul tău este pregătit"
          description="Plata a fost confirmată, iar biletul a fost emis în contul tău."
          ticketNumbers={ticketNumbers}
          detail={workshopNote}
          actions={choiceOpen
            ? [{ href: '/dashboard/tickets', label: walletLabel }, { href: '/congres/workshops', label: 'Alege workshopurile', variant: 'secondary' }]
            : [{ href: '/dashboard/tickets', label: walletLabel }]}
        />
      ) : state === 'pending' ? (
        <PaymentResult
          variant="pending"
          title="Plata este în curs de verificare"
          description="Biletul nu este emis încă. Așteptăm confirmarea procesatorului de plată."
          detail="Nu începe o a doua plată. Poți verifica din nou această stare sau poți vedea dacă biletul a apărut deja în cont."
          extraAction={<PaymentStatusRefresh />}
          actions={[
            { href: '/dashboard/tickets', label: 'Verifică biletele mele' },
            { href: '/payment', label: 'Înapoi la selecția biletelor', variant: 'secondary' },
          ]}
        />
      ) : state === 'failed' ? (
        <PaymentResult
          variant="cancelled"
          title="Plata nu a fost finalizată"
          description="Plata nu a fost finalizată — autentificarea cardului nu a reușit sau plata a fost anulată. Nu ți-a fost retrasă nicio sumă."
          actions={[
            { href: '/payment', label: 'Încearcă din nou' },
            { href: '/dashboard/tickets', label: 'Verifică biletele mele', variant: 'secondary' },
          ]}
        />
      ) : (
        <PaymentResult
          variant="unverified"
          title="Plata nu a putut fi confirmată"
          description="Nu am găsit o plată finalizată pentru acest cont."
          detail="Verifică biletele existente sau revino la selecție înainte de a încerca din nou."
          actions={[
            { href: '/dashboard/tickets', label: 'Verifică biletele mele' },
            { href: '/payment', label: 'Înapoi la selecția biletelor', variant: 'secondary' },
          ]}
        />
      )}
    </PaymentShell>
  )
}
