'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FaArrowLeft, FaMinus, FaPlus } from 'react-icons/fa';
import { getPublicTickets } from '@/app/payment/actions';
import EmbeddedCheckout from './EmbeddedCheckout';
import CheckoutSteps from './CheckoutSteps';
import { useStepFocus } from './useStepFocus';

export type PublicTicket = Awaited<ReturnType<typeof getPublicTickets>>[number];

const filterBallTickets = (all: PublicTicket[]) =>
  all.filter((t) => t.category === 'ball' && t.enabled !== false);

const formatRon = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(2)} RON`;
const ticketsWord = (count: number) => (count === 1 ? '1 bilet' : `${count} bilete`);

interface BallTicketSelectorProps {
  ballMaxTicketsPerUser: number;
  ballTicketAvailableFrom?: string | null;
  ballTicketAvailableTo?: string | null;
  /** How many ball tickets the user has already bought */
  alreadyPurchased?: number;
  initialTickets?: PublicTicket[];
}

export default function BallTicketSelector({
  ballMaxTicketsPerUser,
  ballTicketAvailableFrom,
  ballTicketAvailableTo,
  alreadyPurchased = 0,
  initialTickets,
}: BallTicketSelectorProps) {
  const router = useRouter();
  const groupId = useId();
  // The radio choice on step 1; null until the buyer picks a card.
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<PublicTicket | null>(null);
  // Per ticket, so changing the quantity on one card leaves the others alone.
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [showCheckout, setShowCheckout] = useState(false);
  const [tickets, setTickets] = useState<PublicTicket[]>(() =>
    initialTickets ? filterBallTickets(initialTickets) : []
  );
  const [ticketsLoading, setTicketsLoading] = useState(!initialTickets);
  const [ticketsError, setTicketsError] = useState<string | null>(null);

  const remaining = ballMaxTicketsPerUser - alreadyPurchased;

  // Check availability window
  const now = new Date();
  const availableFrom = ballTicketAvailableFrom ? new Date(ballTicketAvailableFrom) : null;
  const availableTo = ballTicketAvailableTo ? new Date(ballTicketAvailableTo) : null;

  const notYetOpen = availableFrom && now < availableFrom;
  const closed = availableTo && now > availableTo;
  const isOpen = !notYetOpen && !closed;

  const loadTickets = useCallback(async () => {
    setTicketsLoading(true);
    setTicketsError(null);
    try {
      const all = await getPublicTickets();
      setTickets(filterBallTickets(all));
    } catch (error) {
      console.error('Failed to load ball tickets:', error);
      setTicketsError('Nu am putut încărca biletele de bal. Te rugăm să încerci din nou.');
    } finally {
      setTicketsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialTickets) {
      setTickets(filterBallTickets(initialTickets));
      setTicketsLoading(false);
      setTicketsError(null);
      return;
    }
    void loadTickets();
  }, [initialTickets, loadTickets]);

  const ticketKey = (ticket: PublicTicket) => ticket._id || ticket.id || ticket.type;
  const quantityOf = (ticket: PublicTicket) => quantities[ticketKey(ticket)] ?? 1;
  const inCheckout = showCheckout && selectedTicket !== null;
  const headingRef = useStepFocus<HTMLHeadingElement>(inCheckout ? 'checkout' : 'select');

  const purchasable = tickets.filter((ticket) => !ticket.soldOut);
  // A single option is chosen for the buyer; with several, nothing is assumed.
  const chosen = purchasable.find((ticket) => ticketKey(ticket) === chosenKey)
    ?? (chosenKey === null && purchasable.length === 1 ? purchasable[0] : null);

  const handleContinue = () => {
    if (!chosen) return;
    setSelectedTicket(chosen);
    setShowCheckout(true);
  };

  const handlePaymentSuccess = (paymentIntentId: string) => {
    router.push(`/payment/success?payment_intent=${encodeURIComponent(paymentIntentId)}`);
  };

  const clampQuantity = (val: number) =>
    Math.max(1, Math.min(val, remaining));
  const changeQuantity = (ticket: PublicTicket, delta: number) =>
    setQuantities((current) => ({ ...current, [ticketKey(ticket)]: clampQuantity((current[ticketKey(ticket)] ?? 1) + delta) }));

  if (inCheckout && selectedTicket) {
    const quantity = quantityOf(selectedTicket);
    const total = quantity * selectedTicket.price;
    return (
      <div className="space-y-6">
        <CheckoutSteps current={1} />
        <div>
          <button
            type="button"
            onClick={() => setShowCheckout(false)}
            className="btn-ghost -ml-3 min-h-11 px-3 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <FaArrowLeft className="h-3 w-3" aria-hidden="true" />
            Înapoi la bilete
          </button>
          <h2 ref={headingRef} tabIndex={-1} className="mt-2 scroll-mt-[calc(var(--header-h)+1rem)] text-xl font-semibold text-foreground focus:outline-none sm:text-2xl">Finalizează plata</h2>
        </div>

        <section aria-label="Comanda ta" className="rounded-xl border border-border bg-card">
          <dl className="divide-y divide-border text-sm">
            <div className="flex items-baseline justify-between gap-4 px-4 py-3 sm:px-5">
              <dt className="min-w-0">
                <span className="block font-medium text-foreground">{selectedTicket.title}</span>
                <span className="block text-muted-foreground">{quantity} × {formatRon(selectedTicket.price)}</span>
              </dt>
              <dd className="shrink-0 tabular-nums text-foreground">{formatRon(total)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 px-4 py-3 sm:px-5">
              <dt className="font-semibold text-foreground">Total</dt>
              <dd className="shrink-0 text-base font-semibold tabular-nums text-foreground">{formatRon(total)}</dd>
            </div>
          </dl>
        </section>

        <EmbeddedCheckout
          ticketId={selectedTicket._id || selectedTicket.id || ''}
          quantity={quantity}
          totalLabel={formatRon(total)}
          onSuccess={handlePaymentSuccess}
          onError={(e) => console.error('Payment error:', e)}
        />
      </div>
    );
  }

  const canBuy = remaining > 0 && isOpen;
  const chosenQuantity = chosen ? quantityOf(chosen) : 0;

  return (
    <div className="space-y-6">
      <CheckoutSteps current={0} />
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Bilete pentru bal</p>
        <h2 id={`${groupId}-label`} ref={headingRef} tabIndex={-1} className="mt-1 scroll-mt-[calc(var(--header-h)+1rem)] text-xl font-semibold text-foreground focus:outline-none sm:text-2xl">Alege biletele pentru bal</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground sm:text-base">
          Cel mult <strong className="font-semibold text-foreground">{ticketsWord(ballMaxTicketsPerUser)}</strong> de persoană.
        </p>
      </div>

      {/* How much of the per-person allowance is used, as a meter. */}
      {alreadyPurchased > 0 && (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span id={`${groupId}-allowance`} className="font-medium text-foreground">Biletele tale</span>
            <span className="tabular-nums text-muted-foreground">{alreadyPurchased} din {ballMaxTicketsPerUser}</span>
          </div>
          <div
            role="meter"
            aria-labelledby={`${groupId}-allowance`}
            aria-valuemin={0}
            aria-valuemax={ballMaxTicketsPerUser}
            aria-valuenow={Math.min(alreadyPurchased, ballMaxTicketsPerUser)}
            aria-valuetext={`Ai ${ticketsWord(alreadyPurchased)} din ${ballMaxTicketsPerUser}`}
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-success"
              style={{ width: `${Math.min(100, (alreadyPurchased / Math.max(1, ballMaxTicketsPerUser)) * 100)}%` }}
            />
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {remaining > 0 ? `Mai poți cumpăra ${ticketsWord(remaining)}.` : 'Ai atins limita de bilete pentru bal.'}
          </p>
        </div>
      )}

      {/* Availability notice */}
      {notYetOpen && availableFrom && (
        <div role="status" className="rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-foreground">
          <p className="font-medium">Biletele nu sunt disponibile încă</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Se deschid pe {availableFrom.toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
      )}

      {closed && availableTo && (
        <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-foreground">
          <p className="font-medium">Vânzarea biletelor s-a încheiat</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Termenul limită a fost {availableTo.toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
      )}

      {remaining <= 0 && (
        <div role="status" className="rounded-xl border border-border bg-card p-6 text-center">
          <h3 className="text-lg font-semibold text-foreground">Ai atins limita maximă de bilete</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Ai cumpărat {alreadyPurchased} din {ballMaxTicketsPerUser} bilete disponibile.
          </p>
        </div>
      )}

      {/* Loading state */}
      {canBuy && ticketsLoading && (
        <div role="status" aria-live="polite" aria-busy="true" className="grid gap-3">
          <div className="animate-pulse space-y-3 rounded-xl border border-border bg-card p-5 motion-reduce:animate-none">
            <div className="h-5 w-1/2 rounded bg-muted" />
            <div className="h-4 w-3/4 rounded bg-muted/70" />
            <div className="h-4 w-1/3 rounded bg-muted/60" />
          </div>
          <span className="sr-only">Se încarcă biletele de bal disponibile…</span>
        </div>
      )}

      {/* Error state */}
      {canBuy && !ticketsLoading && ticketsError && (
        <div role="alert" className="space-y-4 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-center sm:p-6">
          <p className="text-sm font-medium text-foreground">{ticketsError}</p>
          <button type="button" onClick={() => void loadTickets()} className="btn-secondary">
            Reîncearcă
          </button>
        </div>
      )}

      {/* Ticket cards */}
      {canBuy && !ticketsLoading && !ticketsError && tickets.length > 0 && (
        <div role="radiogroup" aria-labelledby={`${groupId}-label`} className="grid gap-3">
          {tickets.map((ticket) => {
            const key = ticketKey(ticket);
            const inputId = `${groupId}-${key}`;
            const quantity = quantityOf(ticket);
            const checked = chosen !== null && ticketKey(chosen) === key;
            return (
              <article
                key={key}
                data-state={checked ? 'checked' : 'unchecked'}
                data-disabled={ticket.soldOut ? '' : undefined}
                className="group relative rounded-xl border border-border bg-card transition-colors motion-reduce:transition-none data-[state=checked]:border-accent data-[disabled]:opacity-70 [&:not([data-disabled])]:hover:border-accent/60"
              >
                <div className="flex gap-3 p-4 sm:gap-4 sm:p-5">
                  <input
                    id={inputId}
                    type="radio"
                    name={`${groupId}-ticket`}
                    value={key}
                    checked={checked}
                    disabled={ticket.soldOut}
                    onChange={() => setChosenKey(key)}
                    aria-describedby={`${inputId}-price ${inputId}-desc${ticket.soldOut ? ` ${inputId}-status` : ''}`}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full border-2 border-input transition-colors peer-checked:border-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring motion-reduce:transition-none"
                  >
                    <span className="h-2.5 w-2.5 rounded-full bg-accent opacity-0 group-data-[state=checked]:opacity-100" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="min-w-0 text-base font-semibold leading-snug text-foreground sm:text-lg">
                        {/* The label stretches over the card, so the whole card picks the ticket. */}
                        <label
                          htmlFor={inputId}
                          className="cursor-pointer after:absolute after:inset-0 after:rounded-xl after:content-[''] group-data-[disabled]:cursor-not-allowed"
                        >
                          {ticket.title}
                        </label>
                      </h3>
                      <p id={`${inputId}-price`} className="shrink-0 text-right text-base font-semibold tabular-nums text-foreground sm:text-lg">
                        {formatRon(ticket.price)}
                        <span className="block text-xs font-normal text-muted-foreground">per bilet</span>
                      </p>
                    </div>
                    <p id={`${inputId}-desc`} className="mt-1 text-sm leading-relaxed text-muted-foreground">{ticket.description}</p>
                    {ticket.features.length > 0 && (
                      <ul className="mt-3 list-disc space-y-1 pl-4 text-sm text-muted-foreground marker:text-accent">
                        {ticket.features.map((f) => (
                          <li key={f}>{f}</li>
                        ))}
                      </ul>
                    )}
                    {ticket.soldOut && (
                      <p id={`${inputId}-status`} className="status-chip mt-3 bg-muted text-muted-foreground">Epuizat</p>
                    )}
                  </div>
                </div>

                {checked && remaining > 1 && (
                  // Above the stretched label, so the stepper buttons stay usable.
                  <div className="relative z-10 flex items-center justify-between gap-4 border-t border-border px-4 py-2 sm:px-5">
                    <span id={`${inputId}-qty`} className="text-sm font-medium text-foreground">Câte bilete</span>
                    <div role="group" aria-labelledby={`${inputId}-qty`} className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Scade cantitatea"
                        onClick={() => changeQuantity(ticket, -1)}
                        disabled={quantity <= 1}
                        className="btn-icon rounded-lg border border-border disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <FaMinus className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <output aria-live="polite" className="w-8 text-center font-semibold tabular-nums text-foreground">{quantity}</output>
                      <button
                        type="button"
                        aria-label="Crește cantitatea"
                        onClick={() => changeQuantity(ticket, 1)}
                        disabled={quantity >= remaining}
                        className="btn-icon rounded-lg border border-border disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <FaPlus className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {canBuy && !ticketsLoading && !ticketsError && tickets.length === 0 && (
        <div role="status" className="rounded-xl border border-border bg-card px-4 py-10 text-center text-muted-foreground">
          Nu există bilete de bal disponibile momentan.
        </div>
      )}

      {canBuy && !ticketsLoading && !ticketsError && purchasable.length > 0 && (
        // Sticks to the bottom of the screen on phones; the tab bar is hidden
        // on /payment, so only the safe area needs clearing.
        <div className="sticky bottom-0 z-20 -mx-4 border-t border-border bg-background px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:rounded-xl lg:border lg:bg-card lg:p-4">
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1" aria-live="polite">
              {chosen ? (
                <>
                  <p className="truncate text-sm font-medium text-foreground">{chosen.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{ticketsWord(chosenQuantity)}</p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Alege un bilet ca să continui.</p>
              )}
            </div>
            <button type="button" onClick={handleContinue} disabled={!chosen} className="btn-primary shrink-0 tabular-nums">
              {chosen ? `Continuă · ${formatRon(chosen.price * chosenQuantity)}` : 'Continuă'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
