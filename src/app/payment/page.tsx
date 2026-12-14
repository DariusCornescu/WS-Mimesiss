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

export default async function PaymentPage() {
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
      description="Alege biletul potrivit evenimentului și finalizează plata în câțiva pași simpli."
    >
      {!paymentsEnabled ? (
        <div role="status" className="rounded-lg border border-accent/30 bg-accent/10 p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Plăți indisponibile
          </p>
          <h2 className="mt-2 text-xl font-semibold text-foreground">Vânzarea biletelor este momentan închisă</h2>
          <p className="mt-2 leading-relaxed text-muted-foreground">
            Revino mai târziu pentru a verifica disponibilitatea biletelor.
          </p>
        </div>
      ) : !purchaseProfile(user) ? (
        <ProfilePurchaseReminder missing={missingPurchaseDetails(user)} returnTo="/payment" />
      ) : salesNotOpen && salesStart ? (
        <div role="status" className="rounded-lg border border-accent/30 bg-accent/10 p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Vânzarea nu a început
          </p>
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
