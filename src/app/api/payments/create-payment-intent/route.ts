import { currentUser } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { parseWith, paymentIntentInput } from '@/lib/validation'
import { reservePayment, checkoutIntent } from '@/lib/payment-attempts'
import { requireSameOrigin, limitRequests, readSmallJson, requestErrorResponse, RequestError } from '@/lib/request-security'

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    const user = await currentUser()
    if (!user) throw new RequestError(401, 'Conectează-te pentru a continua.')
    await limitRequests(user.id, 'payment-create')
    const parsed = parseWith(paymentIntentInput, await readSmallJson(request))
    if (!parsed.ok) throw new RequestError(400, parsed.error)
    const { attempt, intent } = await checkoutIntent(await reservePayment(user.id, parsed.data.ticketId, parsed.data.quantity, parsed.data.addOnTicketId))
    if (intent.status === 'succeeded' || intent.status === 'processing') {
      // The buyer already paid for this choice: send them to its status, not to a second payment.
      return NextResponse.json(
        { error: 'Plata pentru acest bilet a fost deja trimisă. Verifică starea ei înainte de a plăti din nou.', code: 'payment_processed', paymentIntentId: intent.id },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      )
    }
    // The buyer's own profile name, so the payment form can send it as the billing name.
    return NextResponse.json(
      { clientSecret: intent.client_secret, ...(attempt.buyerName ? { buyerName: attempt.buyerName } : {}) },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  } catch (error) {
    const response = requestErrorResponse(error)
    if (response) return response
    // Stripe's error code (e.g. amount_too_small) names the cause without exposing payment data.
    const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : undefined
    console.error('Payment initialization failed', { code })
    return NextResponse.json({ error: 'Nu am putut inițializa plata. Încearcă din nou.' }, { status: 500 })
  }
}
