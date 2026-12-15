import { currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { syncUserWithDatabase } from '@/lib/auth';
import connectDB from '@/lib/mongodb';
import { IssuedTicket, Payment, Ticket } from '@/models';
import { PaymentAttempt, type PaymentAttemptRecord } from '@/models/PaymentAttempt';
import PaymentStatusRefresh from '@/components/payments/PaymentStatusRefresh';
import { FaTicketAlt, FaCheck, FaTimes, FaCalendar } from 'react-icons/fa';
import type { User as UserType } from '@/types/models';
import Link from 'next/link';
import TicketQRPopover from '@/components/TicketQRPopover';
import PageIntro from '@/components/ui/PageIntro';
import { getAppSettings } from '@/lib/settings';
import ProfilePurchaseReminder from '@/components/ProfilePurchaseReminder';
import { missingPurchaseDetails } from '@/lib/registration-profile';
import { entriesForTickets } from '@/lib/ticket-entitlements';
import { workshopsLabel } from '@/lib/ticket-entries';
import { PATH_CHOICE_HREF } from '@/lib/path-project';
import { isAddOnProduct } from '@/lib/ticket-products';
import { getPathChoiceState, pathChoiceOpen } from '@/lib/path-choice';

export default async function MyTicketsPage() {
  const clerkUser = await currentUser();
  if (!clerkUser) redirect('/auth/login');

  const user: UserType = await syncUserWithDatabase(clerkUser);
  await connectDB();

  // --- Ball tickets: fetched from IssuedTicket (one doc per physical ticket) ---
  const issuedTickets = await IssuedTicket.find({ clerkId: user.clerkId })
    .sort({ ticketNumber: 1 })
    .lean();

  // --- Workshop tickets: still fetched from Payment (single purchase = single ticket) ---
  // Refunded purchases stay listed so the buyer can see what happened to them.
  const workshopPayments = await Payment.find({
    clerkId: user.clerkId,
    status: { $in: ['completed', 'refunded'] },
    $or: [{ ticketCategory: 'workshop' }, { ticketCategory: { $exists: false } }],
  }).sort({ createdAt: -1 }).lean();

  // Enrich workshop payments with ticket product data
  const isValidObjectId = (id: string) => /^[a-f\d]{24}$/i.test(id);
  const ticketIds = [...new Set(workshopPayments.map((p) => p.ticketId).filter((id): id is string => !!id && isValidObjectId(id)))];
  const ticketProducts = await Ticket.find({ _id: { $in: ticketIds } }).lean();
  const ticketMap = new Map(ticketProducts.map((t) => [(t._id as { toString(): string }).toString(), t]));
  const appSettings = await getAppSettings();
  const paidWorkshopCount = workshopPayments.filter((p) => p.status === 'completed').length;
  const choiceOpen = paidWorkshopCount > 0 && pathChoiceOpen(appSettings);
  // The participant's PATH choices, shown next to the ticket that covers them.
  const choice = paidWorkshopCount > 0 ? await getPathChoiceState(user.clerkId) : null;
  const chosenWorkshops = choice?.items.filter((item) => item.chosen) ?? [];
  const choicesLeft = choice ? Math.max(0, choice.limit - choice.chosenCount) : 0;
  const formatDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  // Add-ons follow the tickets they extend (stable sort keeps the date order).
  const isAddOnPayment = (payment: (typeof workshopPayments)[number]) => isAddOnProduct(ticketMap.get(payment.ticketId || '') ?? {}) ? 1 : 0;
  workshopPayments.sort((a, b) => isAddOnPayment(a) - isAddOnPayment(b));

  const ballCount = issuedTickets.filter((t) => t.category === 'ball').length;

  // A payment Stripe has taken but the tickets are not issued yet (the webhook
  // or fulfilment lags). The page must say so instead of inviting a second
  // purchase. An open checkout the buyer never paid does not count.
  let confirmingIntentId: string | null = null;
  const openAttempt = await PaymentAttempt.findOne({ clerkId: user.clerkId, status: 'pending', stripePaymentIntentId: { $exists: true } })
    .select('stripePaymentIntentId').lean() as Pick<PaymentAttemptRecord, 'stripePaymentIntentId'> | null;
  if (openAttempt?.stripePaymentIntentId && process.env.STRIPE_SECRET_KEY) {
    try {
      const { stripe } = await import('@/lib/stripe');
      const intent = await stripe.paymentIntents.retrieve(openAttempt.stripePaymentIntentId);
      if (intent.status === 'processing' || intent.status === 'succeeded') confirmingIntentId = intent.id;
    } catch {
      // Without Stripe the page still lists the tickets already issued.
    }
  }
  // What each ticket covers (workshops, add-on) and the entries left on it.
  const entriesByTicket = await entriesForTickets(issuedTickets);

  // The scanner validates IssuedTicket ids, so a workshop QR must carry the
  // issued ticket's id, never the payment's. Manual payments have none.
  const workshopTicketsByPayment = new Map<string, typeof issuedTickets>();
  for (const ticket of issuedTickets) {
    if (ticket.category !== 'workshop') continue;
    const list = workshopTicketsByPayment.get(ticket.paymentId) ?? [];
    list.push(ticket);
    workshopTicketsByPayment.set(ticket.paymentId, list);
  }

  return (
    <div className="space-y-8">
      <PageIntro
        eyebrow="Participarea mea"
        title="Biletele mele"
        description="Toate biletele achiziționate pentru evenimentele ASMM, într-un singur loc."
      />

      {appSettings.paymentsEnabled && <ProfilePurchaseReminder missing={missingPurchaseDetails(user)} />}

      {confirmingIntentId && (
        <div role="status" className="mimesiss-section-card space-y-4 p-5">
          <div>
            <h3 className="text-lg font-medium text-foreground">Plata ta este în curs de confirmare</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Biletul apare aici imediat ce procesatorul de plată confirmă plata. Nu începe o a doua plată.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <PaymentStatusRefresh />
            <Link
              href={`/payment/success?payment_intent=${encodeURIComponent(confirmingIntentId)}`}
              className="flex min-h-12 items-center justify-center rounded-lg border border-border bg-background px-4 py-3 font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              Vezi starea plății
            </Link>
          </div>
        </div>
      )}

      {/* Based on what is rendered below: a workshop ticket whose payment is
          neither completed nor refunded has no card of its own. */}
      {!confirmingIntentId && ballCount === 0 && workshopPayments.length === 0 && (
        <div className="text-center py-16 mimesiss-section-card">
          <FaTicketAlt className="mx-auto h-12 w-12 text-muted-foreground mb-3" />
          <h3 className="text-lg font-medium text-foreground">Nu ai bilete achiziționate</h3>
          {appSettings.paymentsEnabled ? (
            <>
              <p className="text-muted-foreground text-sm mt-1 mb-6">
                Cumpără un bilet pentru a participa la următorul eveniment.
              </p>
              <Link href="/payment" className="mimesiss-btn-primary inline-flex items-center gap-2">
                <FaTicketAlt className="h-4 w-4" />
                Cumpără bilet
              </Link>
            </>
          ) : (
            <p className="text-muted-foreground text-sm mt-1">
              Vânzarea biletelor este momentan închisă. Biletele cumpărate vor apărea aici.
            </p>
          )}
        </div>
      )}

      {/* Ball tickets — one card per IssuedTicket document */}
      {ballCount > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-foreground">Bilete Bal</h2>
            <span className="bg-primary/10 text-accent text-xs font-medium px-2 py-1 rounded-full">
              {ballCount} bilet{ballCount !== 1 ? 'e' : ''}
            </span>
          </div>
          <div className="grid gap-4">
            {issuedTickets.filter((t) => t.category === 'ball').map((ticket) => (
              <div key={(ticket._id as { toString(): string }).toString()} className="bg-card border border-border rounded-lg overflow-hidden">
                {/* Serial strip */}
                <div className="bg-primary/10 border-b border-border px-5 py-2 flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold text-accent tracking-widest">
                    Bilet #{String(ticket.ticketNumber).padStart(4, '0')}
                  </span>
                  <span className={`text-xs px-2 py-0.5 rounded-full flex items-center gap-1 border ${ticket.status === 'used'
                    ? 'bg-muted text-muted-foreground border-border'
                    : ticket.status === 'cancelled'
                      ? 'bg-destructive/10 text-destructive border-destructive/20'
                      : 'bg-secondary/10 text-secondary border-secondary/20'
                    }`}>
                    {ticket.status === 'cancelled'
                      ? <FaTimes className="h-2.5 w-2.5" aria-hidden="true" />
                      : <FaCheck className="h-2.5 w-2.5" aria-hidden="true" />}
                    {ticket.status === 'used' ? 'Folosit' : ticket.status === 'cancelled' ? 'Anulat' : 'Activ'}
                  </span>
                </div>
                <div className="p-5 flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <span className="text-lg"><FaTicketAlt /></span>
                  </div>
                  <div className="flex-1 min-w-0 flex justify-between items-center">
                    <div>
                      <h3 className="font-semibold text-foreground">{ticket.ticketTitle}</h3>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        {(ticket.pricePerTicket / 100).toFixed(2)} {ticket.currency}
                      </p>
                      <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1">
                        <FaCalendar className="h-3 w-3" />
                        Achiziționat {new Date(ticket.createdAt).toLocaleDateString('ro-RO', {
                          day: 'numeric', month: 'long', year: 'numeric',
                        })}
                      </p>
                      {ticket.status === 'cancelled' && (
                        <p className="text-xs text-destructive mt-2">
                          Biletul a fost anulat sau rambursat și nu mai este valabil la intrare.
                        </p>
                      )}
                    </div>
                    {/* A cancelled ticket is rejected at the door, so it gets no QR. */}
                    {ticket.status !== 'cancelled' && (
                      <TicketQRPopover
                        ticketId={(ticket._id as { toString(): string }).toString()}
                        ticketLabel={`${ticket.ticketTitle} #${String(ticket.ticketNumber).padStart(4, '0')}`}
                      />
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Workshop tickets */}
      {workshopPayments.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-foreground">Bilete Workshop</h2>
          {paidWorkshopCount > 0 && (
            <p className="rounded-lg border border-accent/30 bg-accent/5 px-4 py-3 text-sm leading-relaxed text-muted-foreground" role="status">
              {choiceOpen ? (
                choicesLeft > 0
                  ? <>Alegerea workshopurilor este deschisă. Mai poți alege {choicesLeft === 1 ? 'un workshop' : `${choicesLeft} workshopuri`}. <Link href={PATH_CHOICE_HREF} className="font-semibold text-accent underline-offset-4 hover:underline">Alege workshopurile</Link></>
                  : <>Ți-ai ales toate workshopurile. <Link href={PATH_CHOICE_HREF} className="font-semibold text-accent underline-offset-4 hover:underline">Vezi sau schimbă alegerea</Link></>
              ) : (
                <>Vei putea alege workshopurile în curând. <Link href={PATH_CHOICE_HREF} className="font-semibold text-accent underline-offset-4 hover:underline">Vezi programul și locurile</Link></>
              )}
            </p>
          )}
          {chosenWorkshops.length > 0 && (
            <div className="rounded-lg border border-border bg-card p-5">
              <h3 className="text-base font-semibold text-foreground">Workshopurile mele</h3>
              <ul className="mt-3 divide-y divide-border/60">
                {chosenWorkshops.map((item) => (
                  <li key={item.slug} className="py-3 first:pt-0 last:pb-0">
                    <p className="font-medium leading-snug text-foreground">{item.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{item.doctors.join(' · ')}</p>
                    {(item.day || item.time || item.location) && (
                      <p className="mt-1 text-sm text-muted-foreground">
                        {[item.day ? formatDay(item.day) : null, item.time, item.location].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid gap-4">
            {workshopPayments.map((payment) => {
              const ticketProduct = ticketMap.get(payment.ticketId || '');
              const label = ticketProduct?.title || payment.ticketType || 'Bilet';
              const issued = workshopTicketsByPayment.get((payment._id as { toString(): string }).toString()) ?? [];
              const liveTicket = issued.find((ticket) => ticket.status !== 'cancelled');
              const covered = liveTicket ? entriesByTicket.get(String(liveTicket._id)) : undefined;
              const coveredLabel = covered ? workshopsLabel(covered) : null;
              return (
                <div key={(payment._id as { toString(): string }).toString()} className="bg-card border border-border rounded-lg p-5 flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <FaTicketAlt className="h-5 w-5 text-accent" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg font-semibold leading-snug text-foreground">
                        {ticketProduct?.title || payment.ticketType}
                      </h3>
                      <span className={`text-xs px-2 py-0.5 rounded-full flex items-center gap-1 border ${payment.status === 'completed'
                        ? 'bg-secondary/10 text-secondary border-secondary/20'
                        : 'bg-destructive/10 text-destructive border-destructive/20'
                        }`}>
                        {payment.status === 'completed'
                          ? <><FaCheck className="h-2.5 w-2.5" aria-hidden="true" /> Plătit</>
                          : <><FaTimes className="h-2.5 w-2.5" aria-hidden="true" /> Rambursat</>}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      {(payment.amount / 100).toFixed(2)} {payment.currency}
                    </p>
                    {covered && coveredLabel && (
                      <p className={`mt-2 inline-flex flex-wrap items-center gap-x-2 rounded-md border px-2.5 py-1 text-xs font-semibold ${covered.extraWorkshops > 0 ? 'border-accent/40 bg-accent/10 text-accent' : 'border-border bg-muted/40 text-foreground'}`}>
                        {covered.extraWorkshops > 0 ? `+${covered.extraWorkshops} workshop · ${covered.workshops} workshopuri în total` : coveredLabel}
                        {covered.used > 0 && <span className="font-medium text-muted-foreground">· intrări rămase: {covered.remaining} din {covered.allowed}</span>}
                      </p>
                    )}
                    {ticketProduct?.features && (
                      <ul className="mt-2 space-y-1">
                        {ticketProduct.features.slice(0, 3).map((f) => (
                          <li key={f} className="text-xs text-muted-foreground flex items-center gap-1.5">
                            <FaCheck className="h-2.5 w-2.5 text-accent flex-shrink-0" />
                            {f}
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1">
                      <FaCalendar className="h-3 w-3" />
                      Achiziționat {new Date(payment.createdAt).toLocaleDateString('ro-RO', {
                        day: 'numeric', month: 'long', year: 'numeric',
                      })}
                    </p>
                    {payment.status === 'refunded' && (
                      <p className="mt-3 text-xs text-destructive">
                        Plata a fost rambursată, iar biletul nu mai este valabil la intrare.
                      </p>
                    )}
                    {issued.length > 0 ? (
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        {issued.map((ticket) => {
                          const number = String(ticket.ticketNumber).padStart(4, '0');
                          return (
                            <div key={(ticket._id as { toString(): string }).toString()} className="flex items-center gap-1">
                              {ticket.status === 'cancelled' ? (
                                <span className="text-xs text-destructive">Bilet #{number} anulat</span>
                              ) : (
                                <>
                                  <TicketQRPopover
                                    ticketId={(ticket._id as { toString(): string }).toString()}
                                    ticketLabel={`${label} #${number}`}
                                    detail={workshopsLabel(entriesByTicket.get(String(ticket._id)) ?? { workshops: null, extraWorkshops: 0 }) ?? undefined}
                                  />
                                  <span className="text-xs font-mono text-muted-foreground">
                                    #{number}{ticket.status === 'used' ? ' · folosit' : ''}
                                  </span>
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : payment.status === 'refunded' ? null : ticketProduct && isAddOnProduct(ticketProduct) ? (
                      <p className="mt-3 text-xs text-muted-foreground">
                        Supliment: {ticketProduct?.extraWorkshops === 1 ? 'un workshop' : `${ticketProduct?.extraWorkshops} workshopuri`} în plus față de cele incluse în bilet. Nu are cod QR separat.
                      </p>
                    ) : (
                      <p className="mt-3 text-xs text-muted-foreground">
                        Plată înregistrată de organizatori, fără cod QR de bilet. La intrare, organizatorii îți verifică plata după nume.
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
