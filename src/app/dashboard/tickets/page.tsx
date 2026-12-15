import { currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { syncUserWithDatabase } from '@/lib/auth';
import connectDB from '@/lib/mongodb';
import { IssuedTicket, Payment, Registration, Ticket } from '@/models';
import { PaymentAttempt, type PaymentAttemptRecord } from '@/models/PaymentAttempt';
import PaymentStatusRefresh from '@/components/payments/PaymentStatusRefresh';
import { FaTicketAlt, FaCheck, FaTimes } from 'react-icons/fa';
import type { User as UserType } from '@/types/models';
import Link from 'next/link';
import Wallet from '@/components/wallet/Wallet';
import { PassStatusChip } from '@/components/wallet/PassCard';
import PageIntro from '@/components/ui/PageIntro';
import { getAppSettings } from '@/lib/settings';
import ProfilePurchaseReminder from '@/components/ProfilePurchaseReminder';
import { missingPurchaseDetails } from '@/lib/registration-profile';
import { entriesForTickets } from '@/lib/ticket-entitlements';
import { workshopsLabel } from '@/lib/ticket-entries';
import { attendanceStatus, EVENT_LABELS, personalPass, holderName, orderPasses, passStatus, ticketNumberLabel, ticketPass, type WalletPass } from '@/lib/wallet';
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

  // Wallet: every issued ticket that still admits its holder, plus the
  // personal attendance code for someone with a registration. A workshop
  // ticket is listed only under a payment shown below, as before.
  const holder = holderName(user);
  const listedPaymentIds = new Set(workshopPayments.map((payment) => String(payment._id)));
  const categoryById = new Map<string, 'workshop' | 'ball'>();
  const walletTickets = issuedTickets.filter((ticket) => ticket.category === 'ball' || listedPaymentIds.has(ticket.paymentId));
  const ticketPasses: WalletPass[] = walletTickets.map((ticket) => {
    categoryById.set(String(ticket._id), ticket.category);
    return ticketPass(ticket, { holder, eventLabel: EVENT_LABELS[ticket.category], entries: entriesByTicket.get(String(ticket._id)) });
  });
  const hasRegistration = Boolean(await Registration.exists({ userId: user.clerkId }));
  const attendance = attendanceStatus({
    registration: hasRegistration,
    liveTicket: walletTickets.some((ticket) => ticket.status !== 'cancelled'),
    payment: workshopPayments.some((payment) => payment.status === 'completed'),
  });
  const personal = personalPass(attendance, user.clerkId, holder);
  const passes = orderPasses(
    personal ? [...ticketPasses, personal] : ticketPasses,
    appSettings.eventMode === 'ball',
    (pass) => categoryById.get(pass.id) ?? null,
  );
  const ballTickets = issuedTickets.filter((t) => t.category === 'ball');
  const purchasedOn = (date: Date) => new Date(date).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' });
  const hasTickets = ballCount > 0 || workshopPayments.length > 0;

  return (
    <div className="space-y-8">
      <PageIntro
        eyebrow="Participarea mea"
        title="Biletele mele"
        description="Arată biletul la intrare direct de aici. Plățile și biletele anulate sunt mai jos."
      />

      {appSettings.paymentsEnabled && <ProfilePurchaseReminder missing={missingPurchaseDetails(user)} />}

      {confirmingIntentId && (
        <div role="status" className="space-y-4 rounded-xl border border-warning/40 bg-card p-5">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Plata ta este în curs de confirmare</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Biletul apare aici imediat ce procesatorul de plată confirmă plata. Nu începe o a doua plată.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <PaymentStatusRefresh />
            <Link
              href={`/payment/success?payment_intent=${encodeURIComponent(confirmingIntentId)}`}
              className="btn-secondary w-full"
            >
              Vezi starea plății
            </Link>
          </div>
        </div>
      )}

      {passes.length > 0 && (
        <section aria-labelledby="wallet-heading" className="space-y-3">
          <div>
            <h2 id="wallet-heading" className="text-xl font-semibold text-foreground">
              {passes.length === 1 ? 'Biletul tău' : 'Biletele tale'}
            </h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              {attendance === 'payment'
                ? 'La intrare arăți codul tău personal; organizatorii îți confirmă plata scanându-l.'
                : 'La intrare arăți codul biletului. Codul de prezență îl arăți la fiecare workshop.'}
            </p>
          </div>
          <Wallet passes={passes} />
        </section>
      )}

      {/* Based on what is rendered below: a workshop ticket whose payment is
          neither completed nor refunded has no card of its own. */}
      {!confirmingIntentId && !hasTickets && (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card px-5 py-10 text-center">
          <FaTicketAlt className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-foreground">Nu ai bilete cumpărate</h2>
          {appSettings.paymentsEnabled ? (
            <>
              <p className="max-w-sm text-sm leading-6 text-muted-foreground">
                Cumpără un bilet pentru a participa la următorul eveniment. Apare aici imediat după plată.
              </p>
              <Link href="/payment" className="btn-primary mt-2 w-full sm:w-auto">
                Cumpără bilet
              </Link>
            </>
          ) : (
            <p className="max-w-sm text-sm leading-6 text-muted-foreground">
              Vânzarea biletelor este momentan închisă. Biletele cumpărate vor apărea aici.
            </p>
          )}
        </div>
      )}

      {paidWorkshopCount > 0 && (
        <p className="rounded-lg border border-border bg-card px-4 py-3 text-sm leading-relaxed text-muted-foreground" role="status">
          {choiceOpen ? (
            choicesLeft > 0
              ? <>Alegerea workshopurilor este deschisă. Mai poți alege {choicesLeft === 1 ? 'un workshop' : `${choicesLeft} workshopuri`}. <Link href={PATH_CHOICE_HREF} className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">Alege workshopurile</Link></>
              : <>Ți-ai ales toate workshopurile. <Link href={PATH_CHOICE_HREF} className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">Vezi sau schimbă alegerea</Link></>
          ) : (
            <>Vei putea alege workshopurile în curând. <Link href={PATH_CHOICE_HREF} className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">Vezi programul și locurile</Link></>
          )}
        </p>
      )}

      {chosenWorkshops.length > 0 && (
        <section aria-labelledby="chosen-heading" className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <h2 id="chosen-heading" className="text-base font-semibold text-foreground">Workshopurile mele</h2>
          <ul className="mt-3 divide-y divide-border">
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
        </section>
      )}

      {hasTickets && (
        <section aria-labelledby="history-heading" className="space-y-4">
          <h2 id="history-heading" className="text-xl font-semibold text-foreground">Achiziții</h2>

          {ballTickets.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <h3 className="border-b border-border px-4 py-3 text-base font-semibold text-foreground">
                Bilete bal <span className="font-normal text-muted-foreground">· {ballCount}</span>
              </h3>
              <ul className="divide-y divide-border">
                {ballTickets.map((ticket) => (
                  <li key={String(ticket._id)} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">
                        {ticket.ticketTitle} <span className="font-mono text-muted-foreground">#{ticketNumberLabel(ticket.ticketNumber)}</span>
                      </p>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {(ticket.pricePerTicket / 100).toFixed(2)} {ticket.currency} · achiziționat {purchasedOn(ticket.createdAt)}
                      </p>
                      {ticket.status === 'cancelled' && (
                        <p className="mt-1 text-sm text-destructive">
                          Biletul a fost anulat sau rambursat și nu mai este valabil la intrare.
                        </p>
                      )}
                    </div>
                    <PassStatusChip status={passStatus(ticket.status)} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          {workshopPayments.map((payment) => {
            const ticketProduct = ticketMap.get(payment.ticketId || '');
            const issued = workshopTicketsByPayment.get(String(payment._id)) ?? [];
            const liveTicket = issued.find((ticket) => ticket.status !== 'cancelled');
            const covered = liveTicket ? entriesByTicket.get(String(liveTicket._id)) : undefined;
            const coveredLabel = covered ? workshopsLabel(covered) : null;
            return (
              <article key={String(payment._id)} className="rounded-xl border border-border bg-card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold leading-snug text-foreground">
                      {ticketProduct?.title || payment.ticketType}
                    </h3>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {(payment.amount / 100).toFixed(2)} {payment.currency} · achiziționat {purchasedOn(payment.createdAt)}
                    </p>
                  </div>
                  <span className={`status-chip border ${payment.status === 'completed'
                    ? 'border-success/40 bg-success/15 text-success'
                    : 'border-destructive/40 bg-destructive/15 text-destructive'
                    }`}>
                    {payment.status === 'completed'
                      ? <><FaCheck className="h-3 w-3" aria-hidden="true" /> Plătit</>
                      : <><FaTimes className="h-3 w-3" aria-hidden="true" /> Rambursat</>}
                  </span>
                </div>
                {covered && coveredLabel && (
                  <p className="mt-3 text-sm font-medium text-foreground">
                    {covered.extraWorkshops > 0 ? `+${covered.extraWorkshops} workshop · ${covered.workshops} workshopuri în total` : coveredLabel}
                    {covered.used > 0 && <span className="font-normal text-muted-foreground"> · intrări rămase: {covered.remaining} din {covered.allowed}</span>}
                  </p>
                )}
                {ticketProduct?.features && ticketProduct.features.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {ticketProduct.features.slice(0, 3).map((f) => (
                      <li key={f} className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <FaCheck className="h-3 w-3 flex-shrink-0 text-accent" aria-hidden="true" />
                        {f}
                      </li>
                    ))}
                  </ul>
                )}
                {payment.status === 'refunded' && (
                  <p className="mt-3 text-sm text-destructive">
                    Plata a fost rambursată, iar biletul nu mai este valabil la intrare.
                  </p>
                )}
                {issued.length > 0 ? (
                  <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2" aria-label="Bilete emise">
                    {issued.map((ticket) => (
                      <li key={String(ticket._id)} className="inline-flex items-center gap-2 text-sm">
                        <span className="font-mono text-muted-foreground">#{ticketNumberLabel(ticket.ticketNumber)}</span>
                        <PassStatusChip status={passStatus(ticket.status)} />
                      </li>
                    ))}
                  </ul>
                ) : payment.status === 'refunded' ? null : ticketProduct && isAddOnProduct(ticketProduct) ? (
                  <p className="mt-3 text-sm text-muted-foreground">
                    Supliment: {ticketProduct?.extraWorkshops === 1 ? 'un workshop' : `${ticketProduct?.extraWorkshops} workshopuri`} în plus față de cele incluse în bilet. Nu are cod QR separat.
                  </p>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">
                    Plată înregistrată de organizatori. La intrare arăți codul tău personal din portofelul de mai sus.
                  </p>
                )}
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}

