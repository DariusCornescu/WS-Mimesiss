'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FaArrowLeft, FaCheck } from 'react-icons/fa';
import { getPublicTickets } from '@/app/payment/actions';
import type { Ticket as TicketType } from '@/types/models';
import EmbeddedCheckout from './EmbeddedCheckout';
import CheckoutSteps from './CheckoutSteps';
import { useStepFocus } from './useStepFocus';
import { isAddOnProduct as isAddOn, isBundleProduct } from '@/lib/ticket-products';
import { describeBucharestClock } from '@/lib/bucharest-time';

const ticketKey = (ticket: TicketType) => ticket._id || ticket.id || ticket.type;

const orderTickets = (allTickets: TicketType[]) => {
	// Filter only enabled tickets; add-ons follow the tickets they extend
	const enabledTickets = allTickets.filter(ticket => ticket.enabled !== false);
	return [...enabledTickets.filter(ticket => !isAddOn(ticket)), ...enabledTickets.filter(isAddOn)];
};

interface EnhancedTicketSelectorProps {
	initialTickets?: TicketType[];
}

export default function EnhancedTicketSelector({ initialTickets }: EnhancedTicketSelectorProps = {}) {
	const router = useRouter();
	const groupId = useId();
	// The radio choice on step 1; null until the buyer picks a card.
	const [chosenKey, setChosenKey] = useState<string | null>(null);
	const [selectedTicket, setSelectedTicket] = useState<TicketType | null>(null);
	const [selectedAddOn, setSelectedAddOn] = useState<TicketType | null>(null);
	// Per ticket, so switching the add-on on one card leaves the others alone.
	const [addOnChosen, setAddOnChosen] = useState<Record<string, boolean>>({});
	const [showCheckout, setShowCheckout] = useState(false);
	const [tickets, setTickets] = useState<TicketType[]>(() =>
		initialTickets ? orderTickets(initialTickets) : []
	);
	const [loaded, setLoaded] = useState(Boolean(initialTickets));


	// Fetch tickets on component mount when not preloaded on the server
	useEffect(() => {
		if (initialTickets) {
			setTickets(orderTickets(initialTickets));
			return;
		}
		const fetchTickets = async () => {
			const allTickets = await getPublicTickets();
			setTickets(orderTickets(allTickets));
			setLoaded(true);
		};

		fetchTickets();
	}, [initialTickets]);

	// Someone without a workshop ticket gets the add-on as an option on that
	// ticket, paid together with it, instead of as a card of its own.
	const addOnOffer = tickets.find(ticket => isAddOn(ticket) && !ticket.soldOut && ticket.requiresBaseTicket) ?? null;
	const visibleTickets = tickets.filter(ticket => !(isAddOn(ticket) && ticket.requiresBaseTicket));
	// One ticket with workshop access is enough; a second one adds nothing.
	const ownsWorkshopTicket = tickets.some(ticket => ticket.owned && ticket.workshopAccess);
	const inCheckout = showCheckout && selectedTicket !== null;
	const headingRef = useStepFocus<HTMLHeadingElement>(inCheckout ? 'checkout' : 'select');

	const purchasable = visibleTickets.filter(ticket => !ticket.owned && !ticket.soldOut && !ticket.requiresBaseTicket);
	// A single option is chosen for the buyer; with several, nothing is assumed.
	const chosen = purchasable.find(ticket => ticketKey(ticket) === chosenKey)
		?? (chosenKey === null && purchasable.length === 1 ? purchasable[0] : null);
	const offersAddOnFor = (ticket: TicketType) => Boolean(ticket.workshopAccess && !isBundleProduct(ticket) && addOnOffer && !ticket.soldOut && !ticket.owned);
	const addOnFor = (ticket: TicketType) => (offersAddOnFor(ticket) && addOnChosen[ticketKey(ticket)] ? addOnOffer : null);
	const chosenAddOn = chosen ? addOnFor(chosen) : null;
	const chosenTotal = chosen ? chosen.price + (chosenAddOn?.price ?? 0) : 0;

	const handleContinue = () => {
		if (!chosen) return;
		setSelectedTicket(chosen);
		setSelectedAddOn(chosenAddOn);
		setShowCheckout(true);
	};


	const handlePaymentSuccess = (paymentIntentId: string) => {
		router.push(`/payment/success?payment_intent=${encodeURIComponent(paymentIntentId)}`);
	};

	const handlePaymentError = (error: string) => {
		console.error('Payment error:', error);
		// Keep checkout open for retry
	};

	if (inCheckout && selectedTicket) {
		const total = selectedTicket.price + (selectedAddOn?.price ?? 0);
		return (
			<div className="space-y-6">
				<CheckoutSteps current={1} />
				<div>
					<button
						type="button"
						onClick={() => {
							// Going back means choosing again: nothing was bought, so no
							// card may stay marked as selected or disabled.
							setShowCheckout(false);
							setSelectedTicket(null);
							setSelectedAddOn(null);
						}}
						className="btn-ghost -ml-3 min-h-11 px-3 text-sm font-medium text-muted-foreground hover:text-foreground"
					>
						<FaArrowLeft className="h-3 w-3" aria-hidden="true" />
						Înapoi la bilete
					</button>
					<h2 ref={headingRef} tabIndex={-1} className="mt-2 scroll-mt-[calc(var(--header-h)+1rem)] text-xl font-semibold text-foreground focus:outline-none sm:text-2xl">
						Finalizează plata
					</h2>
				</div>

				<section aria-label="Comanda ta" className="rounded-xl border border-border bg-card">
					<dl className="divide-y divide-border text-sm">
						<div className="flex items-baseline justify-between gap-4 px-4 py-3 sm:px-5">
							<dt className="min-w-0 font-medium text-foreground">{selectedTicket.title}</dt>
							<dd className="shrink-0 tabular-nums text-foreground">{selectedTicket.price} RON</dd>
						</div>
						{selectedAddOn && (
							<div className="flex items-baseline justify-between gap-4 px-4 py-3 sm:px-5">
								<dt className="min-w-0 text-muted-foreground">Un workshop în plus</dt>
								<dd className="shrink-0 tabular-nums text-foreground">+{selectedAddOn.price} RON</dd>
							</div>
						)}
						<div className="flex items-baseline justify-between gap-4 px-4 py-3 sm:px-5">
							<dt className="font-semibold text-foreground">Total</dt>
							<dd className="shrink-0 text-base font-semibold tabular-nums text-foreground">{total} RON</dd>
						</div>
					</dl>
					{selectedTicket.workshopAccess && (
						<p className="border-t border-border px-4 py-3 text-sm leading-relaxed text-muted-foreground sm:px-5">
							Workshopurile le alegi ulterior, din cont. Te anunțăm când se deschide alegerea.
						</p>
					)}
				</section>

				<EmbeddedCheckout
					ticketId={selectedTicket._id || selectedTicket.id || ''}
					addOnTicketId={selectedAddOn ? selectedAddOn._id || selectedAddOn.id : undefined}
					totalLabel={`${total} RON`}
					onSuccess={handlePaymentSuccess}
					onError={handlePaymentError}
				/>
			</div>
		);
	}

	return (
		<div className="space-y-6">
			<CheckoutSteps current={0} />
			<div>
				<h2 id={`${groupId}-label`} ref={headingRef} tabIndex={-1} className="scroll-mt-[calc(var(--header-h)+1rem)] text-xl font-semibold text-foreground focus:outline-none sm:text-2xl">
					Alege biletul
				</h2>
				<p className="mt-1 text-sm leading-relaxed text-muted-foreground sm:text-base">
					Prețul final apare jos, înainte de plată.
				</p>
			</div>

			{loaded && visibleTickets.length === 0 && (
				<div role="status" className="rounded-xl border border-border bg-card px-4 py-10 text-center text-muted-foreground">
					Nu există bilete disponibile momentan.
				</div>
			)}

			{visibleTickets.length > 0 && (
				<div role="radiogroup" aria-labelledby={`${groupId}-label`} className="grid gap-3">
					{visibleTickets.map((ticket) => {
						const key = ticketKey(ticket);
						const inputId = `${groupId}-${key}`;
						const owned = Boolean(ticket.owned);
						const unavailable = Boolean(ticket.soldOut || ticket.requiresBaseTicket);
						const checked = chosen !== null && ticketKey(chosen) === key;
						const offersAddOn = offersAddOnFor(ticket);
						const addOnOn = Boolean(addOnChosen[key]);
						const redundant = !owned && ticket.workshopAccess && ownsWorkshopTicket;
						const state = owned ? 'owned' : checked ? 'checked' : 'unchecked';
						const statusText = ticket.soldOut ? 'Epuizat' : ticket.requiresBaseTicket ? 'Necesită un bilet cu workshopuri' : null;

						return (
							<article
								key={key}
								data-state={state}
								data-disabled={unavailable ? '' : undefined}
								className="group relative rounded-xl border border-border bg-card transition-colors motion-reduce:transition-none data-[state=checked]:border-accent data-[state=owned]:border-success/50 data-[disabled]:opacity-70 [&:not([data-disabled]):not([data-state=owned])]:hover:border-accent/60"
							>
								<div className="flex gap-3 p-4 sm:gap-4 sm:p-5">
									{owned ? (
										<span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full bg-success text-success-foreground" aria-hidden="true">
											<FaCheck className="h-2.5 w-2.5" />
										</span>
									) : (
										<>
											<input
												id={inputId}
												type="radio"
												name={`${groupId}-ticket`}
												value={key}
												checked={checked}
												disabled={unavailable}
												onChange={() => setChosenKey(key)}
												aria-describedby={`${inputId}-price ${inputId}-desc${statusText ? ` ${inputId}-status` : ''}`}
												className="peer sr-only"
											/>
											<span
												aria-hidden="true"
												className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full border-2 border-input transition-colors peer-checked:border-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring motion-reduce:transition-none"
											>
												<span className="h-2.5 w-2.5 rounded-full bg-accent opacity-0 group-data-[state=checked]:opacity-100" />
											</span>
										</>
									)}

									<div className="min-w-0 flex-1">
										<div className="flex items-start justify-between gap-3">
											<div className="min-w-0">
												{ticket.offerEndsAt && (
													<p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
														Ofertă limitată · până la {describeBucharestClock(ticket.offerEndsAt)}
													</p>
												)}
												{isAddOn(ticket) && (
													<p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">Supliment</p>
												)}
												<h3 className="text-base font-semibold leading-snug text-foreground sm:text-lg">
													{owned ? (
														ticket.title
													) : (
														// The label stretches over the card, so the whole card picks the ticket.
														<label
															htmlFor={inputId}
															className="cursor-pointer after:absolute after:inset-0 after:rounded-xl after:content-[''] group-data-[disabled]:cursor-not-allowed"
														>
															{ticket.title}
														</label>
													)}
												</h3>
											</div>
											<p id={`${inputId}-price`} className="shrink-0 text-base font-semibold tabular-nums text-foreground sm:text-lg">
												{ticket.price} RON
											</p>
										</div>
										<p id={`${inputId}-desc`} className="mt-1 text-sm leading-relaxed text-muted-foreground">
											{ticket.description}
										</p>
										{ticket.features.length > 0 && (
											<ul className="mt-3 list-disc space-y-1 pl-4 text-sm text-muted-foreground marker:text-accent">
												{ticket.features.map((feature) => (
													<li key={feature}>{feature}</li>
												))}
											</ul>
										)}
										{statusText && (
											<p id={`${inputId}-status`} className="status-chip mt-3 bg-muted text-muted-foreground">{statusText}</p>
										)}
										{redundant && (
											<p className="mt-3 text-sm leading-relaxed text-warning">
												Ai deja un bilet cu acces la workshopuri. Nu ai nevoie de încă unul.
											</p>
										)}
									</div>
								</div>

								{owned && (
									<div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 sm:px-5">
										<p className="text-sm font-medium text-success">Ai deja acest bilet</p>
										<Link href="/dashboard/tickets" className="btn-secondary min-h-11 px-4 text-sm">
											Deja cumpărat · Vezi biletul
										</Link>
									</div>
								)}

								{offersAddOn && addOnOffer && (
									// Above the stretched label, so tapping here only toggles the add-on.
									<div className="relative z-10 border-t border-border px-4 py-2 sm:px-5">
										<label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
											<span className="min-w-0 text-sm">
												<span className="block font-medium text-foreground">Adaugă un workshop în plus</span>
												<span className="block text-muted-foreground">+{addOnOffer.price} RON, plătit împreună cu biletul</span>
											</span>
											<input
												type="checkbox"
												role="switch"
												checked={addOnOn}
												onChange={(event) => {
													const on = event.target.checked;
													setAddOnChosen(current => ({ ...current, [key]: on }));
													// Adding the extra workshop only makes sense with this ticket.
													if (on) setChosenKey(key);
												}}
												className="peer sr-only"
											/>
											<span
												aria-hidden="true"
												className="relative h-6 w-11 flex-none rounded-full border border-input bg-muted transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-muted-foreground after:transition-transform after:content-[''] peer-checked:border-accent peer-checked:bg-accent peer-checked:after:translate-x-5 peer-checked:after:bg-accent-foreground peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring motion-reduce:transition-none motion-reduce:after:transition-none"
											/>
										</label>
									</div>
								)}
							</article>
						);
					})}
				</div>
			)}

			{purchasable.length > 0 && (
				<>
					<p className="text-sm leading-relaxed text-muted-foreground">
						Plata se face securizat prin Stripe. Biletul apare în cont imediat după confirmare.
					</p>
					{/* Sticks to the bottom of the screen on phones while the cards
					    scroll. The tab bar is hidden on /payment, so only the safe
					    area needs clearing. */}
					<div className="sticky bottom-0 z-20 -mx-4 border-t border-border bg-background px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:rounded-xl lg:border lg:bg-card lg:p-4">
						<div className="flex items-center gap-4">
							<div className="min-w-0 flex-1" aria-live="polite">
								{chosen ? (
									<>
										<p className="truncate text-sm font-medium text-foreground">{chosen.title}</p>
										<p className="truncate text-xs text-muted-foreground">
											{chosenAddOn ? 'Cu un workshop în plus' : 'Total de plată'}
										</p>
									</>
								) : (
									<p className="text-sm text-muted-foreground">Alege un bilet ca să continui.</p>
								)}
							</div>
							<button
								type="button"
								onClick={handleContinue}
								disabled={!chosen}
								className="btn-primary shrink-0 tabular-nums"
							>
								{chosen ? `Continuă · ${chosenTotal} RON` : 'Continuă'}
							</button>
						</div>
					</div>
				</>
			)}
		</div>
	);

}
