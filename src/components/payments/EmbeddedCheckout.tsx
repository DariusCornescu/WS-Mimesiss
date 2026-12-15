'use client';

import {
	Elements,
	PaymentElement,
	useElements,
	useStripe
} from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { FaSpinner } from 'react-icons/fa';
import { BRAND } from '@/lib/brand';

// Load Stripe outside of component render to avoid recreating
const stripePromise = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ? loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY) : null;

interface EmbeddedCheckoutProps {
	ticketId: string;
	quantity?: number;
	/** Add-on paid together with the ticket, in the same payment. */
	addOnTicketId?: string;
	/** Amount shown on the pay button, e.g. "250 RON". */
	totalLabel?: string;
	onSuccess?: (paymentIntentId: string) => void;
	onError?: (error: string) => void;
}

// Server refusals the buyer cannot fix by trying again: show where to look instead.
const FINAL_CODES = new Set(['already_owned', 'base_ticket_required', 'payment_review']);

/** Reads a JSON body without throwing on HTML or empty error pages. */
async function readJson(res: Response): Promise<{ error?: unknown; code?: unknown; [key: string]: unknown }> {
	try {
		const data = await res.json();
		return data && typeof data === 'object' ? data : {};
	} catch {
		return {};
	}
}

const errorText = (data: { error?: unknown }, fallback: string) =>
	typeof data.error === 'string' && data.error.trim() ? data.error : fallback;

function CheckoutForm({ buyerName, totalLabel, onSuccess, onError, onRestart }: { buyerName?: string; totalLabel?: string; onSuccess?: (paymentIntentId: string) => void; onError?: (error: string) => void; onRestart: () => void }) {
	const stripe = useStripe();
	const elements = useElements();
	const router = useRouter();
	const [isLoading, setIsLoading] = useState(false);
	const [message, setMessage] = useState('');
	// The checkout was cancelled at Stripe (for example after a long pause); it needs a new one.
	const [expired, setExpired] = useState(false);

	const finish = (paymentIntentId: string) => {
		// Stay busy until the success page replaces this form, so it cannot be submitted twice.
		if (onSuccess) onSuccess(paymentIntentId);
		else router.push(`/payment/success?payment_intent=${encodeURIComponent(paymentIntentId)}`);
	};

	const handleSubmit = async (event: React.FormEvent) => {
		event.preventDefault();

		if (!stripe || !elements || isLoading) {
			return;
		}

		setIsLoading(true);
		setMessage('');

		const { error, paymentIntent } = await stripe.confirmPayment({
			elements,
			confirmParams: {
				return_url: `${window.location.origin}/payment/success`,
				// The profile name becomes the billing name, so Stripe shows who paid
				// for every method, not only for wallets that send a name themselves.
				...(buyerName ? { payment_method_data: { billing_details: { name: buyerName } } } : {}),
			},
			redirect: 'if_required',
		});

		if (error) {
			const intent = error.payment_intent;
			if (intent && (intent.status === 'succeeded' || intent.status === 'processing')) {
				finish(intent.id);
				return;
			}
			if (intent?.status === 'canceled') {
				setExpired(true);
				setMessage('Sesiunea de plată a expirat și a fost anulată. Nu ți-a fost retrasă nicio sumă. Reia plata pentru a continua.');
				onError?.(error.message || 'Payment intent canceled');
			} else if (error.type === "card_error" || error.type === "validation_error") {
				setMessage(error.message || 'A apărut o eroare la procesarea plății');
				onError?.(error.message || 'A apărut o eroare la procesarea plății');
			} else {
				setMessage('A apărut o eroare neașteptată');
				onError?.(error.message || 'A apărut o eroare neașteptată');
			}
		} else if (paymentIntent?.status === 'succeeded' || paymentIntent?.status === 'processing') {
			finish(paymentIntent.id);
			return;
		}

		setIsLoading(false);
	};

	return (
		<form onSubmit={handleSubmit} className="space-y-5">
			<h3 className="text-base font-semibold text-foreground">Metoda de plată</h3>

			<PaymentElement
				options={{
					layout: 'accordion',
					paymentMethodOrder: ['google_pay', 'apple_pay', 'card'],
					wallets: {
						applePay: 'auto',
						googlePay: 'auto'
					},
					// Sent on confirmation from the profile instead of being asked again.
					...(buyerName ? { fields: { billingDetails: { name: 'never' as const } } } : {}),
					defaultValues: {
						billingDetails: {
							email: '',
						}
					}
				}}
			/>

			{message && (
				<div role="alert" aria-live="assertive" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-foreground">
					{message}
				</div>
			)}

			{/* Thumb-reachable on phones: the pay button stays at the bottom of
			    the screen while the form scrolls. The tab bar is hidden here. */}
			<div className="sticky bottom-0 z-20 -mx-4 border-t border-border bg-background px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
				{expired ? (
					<button type="button" onClick={onRestart} className="btn-primary w-full">
						Reia plata
					</button>
				) : (
					<button
						type="submit"
						disabled={isLoading || !stripe || !elements}
						aria-busy={isLoading || undefined}
						className="btn-primary w-full tabular-nums"
					>
						{isLoading && <FaSpinner className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
						{isLoading ? 'Se procesează…' : totalLabel ? `Plătește ${totalLabel}` : 'Finalizează plata'}
					</button>
				)}
				<p className="mt-2 text-center text-xs text-muted-foreground">Plată procesată securizat de Stripe.</p>
			</div>
		</form>
	);
}

export default function EmbeddedCheckout(props: EmbeddedCheckoutProps) {
  return <PaymentCheckout key={props.ticketId + ':' + (props.quantity || 1) + ':' + (props.addOnTicketId || '')} {...props} />;
}

function PaymentCheckout({ ticketId, quantity = 1, addOnTicketId, totalLabel, onSuccess, onError }: EmbeddedCheckoutProps) {
	const [clientSecret, setClientSecret] = useState('');
	const [buyerName, setBuyerName] = useState<string | undefined>();
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [pendingPayment, setPendingPayment] = useState(false);
  const [errorCode, setErrorCode] = useState<string | undefined>();
  const [paidIntentId, setPaidIntentId] = useState<string | undefined>();

  useEffect(() => {
    const controller = new AbortController();
    async function initialize() {
      try {
        const res = await fetch('/api/payments/create-payment-intent', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(addOnTicketId ? { ticketId, quantity, addOnTicketId } : { ticketId, quantity }), signal: controller.signal,
        });
        const data = await readJson(res);
        if (controller.signal.aborted) return;
        if (!res.ok || typeof data.clientSecret !== 'string') {
          const code = typeof data.code === 'string' ? data.code : undefined;
          setPendingPayment(code === 'payment_pending');
          setErrorCode(code);
          setPaidIntentId(code === 'payment_processed' && typeof data.paymentIntentId === 'string' ? data.paymentIntentId : undefined);
          setError(errorText(data, 'Nu am putut inițializa plata. Încearcă din nou.'));
          return;
        }
        setClientSecret(data.clientSecret);
        setBuyerName(typeof data.buyerName === 'string' && data.buyerName.trim() ? data.buyerName : undefined);
      } catch {
        // Network failure or abort; never show the browser's own error text.
        if (!controller.signal.aborted) setError('Nu am putut inițializa plata. Verifică conexiunea și încearcă din nou.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void initialize();
    return () => controller.abort();
  }, [ticketId, quantity, addOnTicketId, retry]);

  async function retryPayment() {
    setLoading(true);
    setError('');
    if (pendingPayment) {
      try {
        const res = await fetch('/api/payments/cancel-pending', { method: 'POST' });
        if (!res.ok) {
          setError(errorText(await readJson(res), 'Nu am putut anula plata. Încearcă din nou.'));
          setLoading(false);
          return;
        }
        setPendingPayment(false);
      } catch {
        setError('Nu am putut anula plata. Verifică conexiunea și încearcă din nou.');
        setLoading(false);
        return;
      }
    }
    setErrorCode(undefined);
    setPaidIntentId(undefined);
    setRetry(value => value + 1);
  }

  // Starts a new checkout after the current one was cancelled at Stripe.
  function restartPayment() {
    setClientSecret('');
    setError('');
    setLoading(true);
    setRetry(value => value + 1);
  }

	if (loading) {
		return (
			<div role="status" aria-live="polite" className="flex min-h-40 items-center justify-center gap-2 rounded-xl border border-border bg-card p-6">
				<FaSpinner className="h-5 w-5 animate-spin text-accent motion-reduce:animate-none" aria-hidden="true" />
				<span className="text-sm text-muted-foreground">Pregătim plata securizată…</span>
			</div>
		);
	}

	if (error) {
		return (
			<div className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6">
				<div role="alert" aria-live="assertive" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm leading-relaxed text-foreground">
					{error}
				</div>
				{paidIntentId ? (
					<Link
						href={`/payment/success?payment_intent=${encodeURIComponent(paidIntentId)}`}
						className="btn-primary w-full"
					>
						Vezi starea plății
					</Link>
				) : errorCode && FINAL_CODES.has(errorCode) ? (
					<Link
						href="/dashboard/tickets"
						className="btn-secondary w-full"
					>
						Vezi biletele mele
					</Link>
				) : (
				<button
					type="button"
					onClick={retryPayment}
					className="btn-secondary w-full"
				>
					{pendingPayment ? 'Anulează plata anterioară și continuă' : 'Încearcă din nou'}
				</button>
				)}
			</div>
		);
	}

	// Night theme with every colour taken from the token mirrors in BRAND, so
	// the form reads as part of the page. Accent (rose) carries focus and
	// selection: the burgundy primary is too dark to see on the dark surface.
	const appearance = {
		theme: 'night' as const,
		variables: {
			colorPrimary: BRAND.accent,
			colorBackground: BRAND.background,
			colorText: BRAND.foreground,
			colorTextSecondary: BRAND.mutedForeground,
			colorTextPlaceholder: BRAND.mutedForeground,
			colorDanger: BRAND.destructive,
			colorSuccess: BRAND.success,
			colorWarning: BRAND.warning,
			colorIconTab: BRAND.mutedForeground,
			colorIconTabSelected: BRAND.foreground,
			fontFamily: 'Inter, system-ui, sans-serif',
			fontSizeBase: '16px',
			spacingUnit: '4px',
			borderRadius: '8px',
		},
		rules: {
			'.AccordionItem': {
				backgroundColor: BRAND.card,
				border: `1px solid ${BRAND.border}`,
				boxShadow: 'none',
			},
			'.AccordionItem--selected': {
				borderColor: BRAND.accent,
			},
			'.Tab': {
				backgroundColor: BRAND.card,
				border: `1px solid ${BRAND.border}`,
				color: BRAND.mutedForeground,
				boxShadow: 'none',
			},
			'.Tab--selected': {
				borderColor: BRAND.accent,
				color: BRAND.foreground,
			},
			'.Input': {
				backgroundColor: BRAND.background,
				border: `1px solid ${BRAND.neutralBorder}`,
				color: BRAND.foreground,
				boxShadow: 'none',
			},
			'.Input:focus': {
				borderColor: BRAND.accent,
				boxShadow: `0 0 0 2px ${BRAND.accent}66`,
			},
			'.Input--invalid': {
				borderColor: BRAND.destructive,
			},
			'.Label': {
				color: BRAND.foreground,
				fontWeight: '500',
			},
		}
	};

	const options = {
		clientSecret,
		appearance,
		locale: 'ro' as const,
	};

	return (
		// PAY-13: on phones the form runs edge to edge of the page column, with
		// no card padding stacked on the shell's, so the Payment Element keeps
		// its full width. From `sm` up it sits in a quiet bordered panel.
		<div className="sm:rounded-xl sm:border sm:border-border sm:bg-card sm:p-6">
			{clientSecret && (
				<Elements options={options} stripe={stripePromise}>
					<CheckoutForm buyerName={buyerName} totalLabel={totalLabel} onSuccess={onSuccess} onError={onError} onRestart={restartPayment} />
				</Elements>
			)}
		</div>
	);
}
