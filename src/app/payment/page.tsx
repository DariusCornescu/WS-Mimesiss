import Link from 'next/link';
import { currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { syncUserWithDatabase } from '@/lib/auth';
import { User } from '@/types/models';
import EnhancedTicketSelector from '@/components/payments/EnhancedTicketSelector';
import BallTicketSelector from '@/components/payments/BallTicketSelector';
import { getAppSettings } from '@/lib/settings';
import connectDB from '@/lib/mongodb';
import { Payment } from '@/models';
import PaymentShell from '@/components/payments/PaymentShell';
import { describeBucharestTime } from '@/lib/bucharest-time';
import { missingPurchaseDetails, purchaseProfile } from '@/lib/registration-profile';
import ProfilePurchaseReminder from '@/components/ProfilePurchaseReminder';
import { getPublicTickets } from '@/app/payment/actions';
import { loginUrl } from '@/lib/return-to';

const INSTAGRAM_URL = 'https://www.instagram.com/asmm.bucuresti?igsh=MWExZHc0Y3hrNWh1bg==';

/** Shown while an operator keeps ticket sales off in /admin/settings; no sign-in needed to read it. */
function TicketsComingSoon() {
  return (
    <div role="status" className="rounded-2xl border border-border bg-card p-6 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent">În curând</p>
      <h2 className="mt-3 text-2xl font-semibold text-foreground">Biletele pentru următorul eveniment apar aici</h2>
      <p className="mt-3 max-w-xl leading-relaxed text-muted-foreground">
        Momentan nu sunt bilete la vânzare. Anunțăm deschiderea vânzărilor pe site și pe Instagram.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/proiecte" className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">Vezi proiectele ASMM</Link>
        <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full border border-border px-5 font-semibold text-foreground transition hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">@asmm.bucuresti pe Instagram</a>
      </div>
    </div>
  );
}

export default async function PaymentPage() {
  // Sales off: say so before asking anyone to sign in.
  if ((await getAppSettings())?.paymentsEnabled === false) {
    return (
      <PaymentShell title="Bilete" description="Vânzarea biletelor se deschide de către organizatori când evenimentul este anunțat.">
        <TicketsComingSoon />
      </PaymentShell>
    );
  }

  const clerkUser = await currentUser();

  if (!clerkUser) {
    redirect(loginUrl('/payment'));
  }

  const user: User = await syncUserWithDatabase(clerkUser, { returnTo: '/payment' });
  const appSettings = await getAppSettings();
  const paymentsEnabled = appSettings?.paymentsEnabled ?? true;
  const eventMode = appSettings?.eventMode || 'workshops';
  // The server enforces this again when a payment is created.
  const salesStart = eventMode === 'workshops' ? appSettings?.ticketSalesStartTime ?? null : null;
  const salesNotOpen = salesStart !== null && Date.now() < Date.parse(salesStart);

  // For ball mode: calculate how many ball tickets this user already owns
  let alreadyPurchasedBallTickets = 0;
  if (eventMode === 'ball') {
    await connectDB();
    const ballPayments = await Payment.find({
      clerkId: user.clerkId,
      ticketCategory: 'ball',
      status: 'completed',
    }).lean();
    alreadyPurchasedBallTickets = ballPayments.reduce(
      (sum: number, p: { quantity?: number }) => sum + (p.quantity || 1),
      0
    );
  }
  const initialTickets = paymentsEnabled && purchaseProfile(user) && !(salesNotOpen && salesStart) && eventMode !== 'ball'
    ? await getPublicTickets()
    : undefined;

  return (
    <PaymentShell
      title="Finalizează participarea"
      description="Alegi biletul, plătești, iar biletul apare imediat în cont."
    >
      {!paymentsEnabled ? (
        <TicketsComingSoon />
      ) : !purchaseProfile(user) ? (
        <ProfilePurchaseReminder missing={missingPurchaseDetails(user)} returnTo="/payment" />
      ) : salesNotOpen && salesStart ? (
        <div role="status" className="rounded-xl border border-border bg-card p-5">
          <p className="text-sm font-medium text-muted-foreground">Vânzarea nu a început</p>
          <h2 className="mt-2 text-xl font-semibold text-foreground">
            Biletele se pun în vânzare pe {describeBucharestTime(salesStart)}
          </h2>
          <p className="mt-2 leading-relaxed text-muted-foreground">
            Reîncarcă pagina la ora deschiderii pentru a alege biletul.
          </p>
        </div>
      ) : eventMode === 'ball' ? (
        <BallTicketSelector
          ballMaxTicketsPerUser={appSettings.ballMaxTicketsPerUser ?? 2}
          ballTicketAvailableFrom={
            appSettings.ballTicketAvailableFrom
              ? new Date(appSettings.ballTicketAvailableFrom).toISOString()
              : null
          }
          ballTicketAvailableTo={
            appSettings.ballTicketAvailableTo
              ? new Date(appSettings.ballTicketAvailableTo).toISOString()
              : null
          }
          alreadyPurchased={alreadyPurchasedBallTickets}
        />
      ) : (
        <EnhancedTicketSelector initialTickets={initialTickets} />
      )}
    </PaymentShell>
  );
}
