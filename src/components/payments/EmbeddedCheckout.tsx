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

function CheckoutForm({ buyerName, onSuccess, onError, onRestart }: { buyerName?: string; onSuccess?: (paymentIntentId: string) => void; onError?: (error: string) => void; onRestart: () => void }) {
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
		<form onSubmit={handleSubmit} className="space-y-6">
			<div>
				<p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Procesare securizată</p>
				<h3 className="mt-2 text-xl font-semibold text-foreground">Alege metoda de plată</h3>
				<p className="mt-1 text-sm leading-relaxed text-muted-foreground">
					Completează datele în formularul securizat de mai jos.
				</p>
			</div>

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
				<div role="alert" aria-live="assertive" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-foreground">
					{message}
				</div>
			)}

			{expired ? (
				<button
					type="button"
					onClick={onRestart}
					className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-accent/50 bg-primary px-4 py-3 font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
				>
					Reia plata
				</button>
			) : (
			<button
				type="submit"
				disabled={isLoading || !stripe || !elements}
				className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-accent/50 bg-primary px-4 py-3 font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
			>
				{isLoading && <FaSpinner className="h-4 w-4 animate-spin" aria-hidden="true" />}
				{isLoading ? 'Se procesează...' : 'Finalizează plata'}
			</button>
			)}
		</form>
	);
}

export default function EmbeddedCheckout(props: EmbeddedCheckoutProps) {
  return <PaymentCheckout key={props.ticketId + ':' + (props.quantity || 1) + ':' + (props.addOnTicketId || '')} {...props} />;
}

function PaymentCheckout({ ticketId, quantity = 1, addOnTicketId, onSuccess, onError }: EmbeddedCheckoutProps) {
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
			<div role="status" aria-live="polite" className="flex items-center justify-center rounded-lg border border-border bg-card p-8">
				<FaSpinner className="h-6 w-6 animate-spin text-accent" aria-hidden="true" />
				<span className="ml-2 text-muted-foreground">Încărcare...</span>
			</div>
		);
	}

	if (error) {
		return (
			<div className="rounded-lg border border-border bg-card p-6 text-center sm:p-8">
				<div role="alert" aria-live="assertive" className="mb-5 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-foreground">
					{error}
				</div>
				{paidIntentId ? (
					<Link
						href={`/payment/success?payment_intent=${encodeURIComponent(paidIntentId)}`}
						className="flex min-h-12 w-full items-center justify-center rounded-lg border border-accent/50 bg-primary px-4 py-3 font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
					>
						Vezi starea plății
					</Link>
				) : errorCode && FINAL_CODES.has(errorCode) ? (
					<Link
						href="/dashboard/tickets"
						className="flex min-h-12 w-full items-center justify-center rounded-lg border border-border bg-background px-4 py-3 font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
					>
						Vezi biletele mele
					</Link>
				) : (
				<button
					type="button"
					onClick={retryPayment}
					className="min-h-12 w-full rounded-lg border border-border bg-background px-4 py-3 font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
				>
					{pendingPayment ? 'Anulează plata anterioară și continuă' : 'Încearcă din nou'}
				</button>
				)}
			</div>
		);
	}

	const appearance = {
		theme: 'stripe' as const,
		variables: {
			colorPrimary: BRAND.primary,
			colorBackground: BRAND.background,
			colorText: BRAND.foreground,
			colorDanger: BRAND.destructive,
			fontFamily: 'Inter, system-ui, sans-serif',
			spacingUnit: '4px',
			borderRadius: '6px',
		},
		rules: {
			'.Tab': {
				backgroundColor: BRAND.background,
				border: `1px solid ${BRAND.primary}`,
				color: BRAND.mutedForeground,
			},
			'.Tab--selected': {
				backgroundColor: BRAND.primary,
				color: BRAND.onPrimary,
			},
			'.Input': {
				backgroundColor: BRAND.background,
				border: `1px solid ${BRAND.neutralBorder}`,
				color: BRAND.foreground,
			},
			'.Input:focus': {
				borderColor: BRAND.accent,
				boxShadow: `0 0 0 2px ${BRAND.accent}33`,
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
		<div className="mx-auto max-w-md rounded-lg border border-border bg-card p-5 shadow-lg sm:p-6">
			{clientSecret && (
				<>
					<Elements options={options} stripe={stripePromise}>
						<CheckoutForm buyerName={buyerName} onSuccess={onSuccess} onError={onError} onRestart={restartPayment} />
					</Elements>
				</>
			)}
		</div>
	);
}
