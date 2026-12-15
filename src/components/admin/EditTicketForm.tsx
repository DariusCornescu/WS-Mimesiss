'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { FaArrowLeft, FaTicketAlt } from 'react-icons/fa'
import { updateTicket } from '../../app/admin/tickets/actions'
import { Ticket } from '@/types/models'
import PageIntro from '@/components/ui/PageIntro'

interface EditTicketFormProps {
	ticket: Ticket
}

export default function EditTicketForm({ ticket }: EditTicketFormProps) {
	const [error, setError] = useState<string | null>(null)
	const [isPending, startTransition] = useTransition()
	const router = useRouter()
	// Entitlements are read live from the ticket type; once it has sold they
	// stay as they are so buyers keep what they paid for.
	const sold = ticket.sold ?? 0
	const entitlementsLocked = sold > 0

	async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault()
		setError(null)

		const formData = new FormData(event.currentTarget)
		
		// Extract and parse form data
		const title = formData.get('title') as string
		const description = formData.get('description') as string
		const price = parseFloat(formData.get('price') as string)
		const featuresString = formData.get('features') as string
		const features = featuresString.split(',').map(f => f.trim()).filter(f => f.length > 0)
		const type = formData.get('type') as string
		const enabled = formData.get('enabled') === 'on'
		const category = entitlementsLocked
			? ticket.category || 'workshop'
			: (formData.get('category') as 'workshop' | 'ball') || 'workshop'
		const workshopAccess = entitlementsLocked
			? ticket.workshopAccess === true
			: formData.get('workshopAccess') === 'on'
		const maxQuantityValue = formData.get('maxQuantity') as string
		const maxQuantity = maxQuantityValue ? Number(maxQuantityValue) : null
		const extraWorkshopsValue = formData.get('extraWorkshops') as string
		const extraWorkshops = entitlementsLocked
			? ticket.extraWorkshops ?? 0
			: extraWorkshopsValue ? Number(extraWorkshopsValue) : 0

		// Get the ticket ID - use id property (not _id)
		const ticketId = ticket.id || ticket._id
		
		if (!ticketId) {
			setError('ID bilet invalid')
			return
		}

		startTransition(async () => {
			try {
				const result = await updateTicket(ticketId, {
					title,
					description,
					price,
					features,
					type,
					enabled,
					category,
					maxQuantity,
					workshopAccess,
					extraWorkshops,
				})
				if (!result.success) {
					setError(result.error)
					return
				}
				router.push('/admin/tickets')
			} catch (err) {
				setError(err instanceof Error ? err.message : 'A apărut o eroare')
			}
		})
	}

	return (
		<div className="space-y-6">
			<PageIntro
				eyebrow="Administrare · Bilete"
				title={`Editează ${ticket.title}`}
				description="Actualizează disponibilitatea, prețul și beneficiile acestui tip de bilet."
				actions={(
					<Link
						href="/admin/tickets"
						className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-muted/60 px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
					>
						<FaArrowLeft aria-hidden="true" className="h-4 w-4" />
						Înapoi la bilete
					</Link>
				)}
			/>

			<form onSubmit={handleSubmit} aria-busy={isPending} className="space-y-6">

				{error && (
					<div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
						{error}
					</div>
				)}

				<div className="mimesiss-section-card p-5 sm:p-7">
					<div className="mb-6 flex items-start gap-4 border-b border-border/70 pb-5">
						<div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-accent/25 bg-primary/20 text-accent">
							<FaTicketAlt aria-hidden="true" />
						</div>
						<div>
							<h2 className="text-xl font-semibold text-foreground">Detaliile biletului</h2>
							<p className="mt-1 text-sm leading-6 text-muted-foreground">Modificările devin active după salvare.</p>
						</div>
					</div>

					{entitlementsLocked && (
						<p id="entitlements-locked" className="mb-5 rounded-lg border border-accent/30 bg-accent/10 px-4 py-3 text-sm leading-6 text-foreground">
							Biletul are deja {sold} {sold === 1 ? 'vânzare' : 'vânzări'} sau plăți în curs. Categoria, accesul la workshopuri și workshopurile suplimentare nu se mai pot schimba, ca participanții să păstreze ce au plătit. Pentru alte condiții, creează un bilet nou.
						</p>
					)}

					<div className="grid gap-5 md:grid-cols-2">
						<div>
							<label htmlFor="title" className="mb-2 block text-sm font-semibold text-foreground">Titlu bilet <span className="text-destructive">*</span></label>
							<input id="title" type="text" name="title" required disabled={isPending} defaultValue={ticket.title} className="mimesiss-input min-h-12" />
						</div>
						<div>
							<label htmlFor="type" className="mb-2 block text-sm font-semibold text-foreground">Tip bilet <span className="text-destructive">*</span></label>
							<input id="type" type="text" name="type" required disabled={isPending} defaultValue={ticket.type} className="mimesiss-input min-h-12" />
						</div>
					</div>

					<div className="mt-5">
						<label htmlFor="description" className="mb-2 block text-sm font-semibold text-foreground">
							Descriere <span className="text-destructive">*</span>
						</label>
						<textarea
							id="description"
							name="description"
							required
							disabled={isPending}
							rows={4}
							defaultValue={ticket.description}
							className="mimesiss-input"
						/>
					</div>

					<div className="mt-5 grid gap-5 md:grid-cols-2">
						<div>
							<label htmlFor="price" className="mb-2 block text-sm font-semibold text-foreground">Preț (RON) <span className="text-destructive">*</span></label>
							<input id="price" type="number" name="price" required disabled={isPending} min="0" step="0.01" defaultValue={ticket.price} className="mimesiss-input min-h-12" />
						</div>

						<fieldset>
							<legend className="mb-2 block text-sm font-semibold text-foreground">Categorie bilet</legend>
							<div className="grid grid-cols-2 gap-2">
								{(['workshop', 'ball'] as const).map((category) => (
									<label key={category} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-border bg-background/40 px-3 py-2 text-sm text-foreground transition hover:bg-muted/50">
										<input type="radio" name="category" value={category} defaultChecked={(ticket.category || 'workshop') === category} disabled={isPending || entitlementsLocked} aria-describedby={entitlementsLocked ? 'entitlements-locked' : undefined} className="h-4 w-4 accent-primary" />
										{category === 'workshop' ? 'Workshop' : 'Bal'}
									</label>
								))}
							</div>
						</fieldset>
					</div>

					<div className="mt-5">
						<label htmlFor="maxQuantity" className="mb-2 block text-sm font-semibold text-foreground">
							Număr total de bilete
						</label>
						<input id="maxQuantity" type="number" name="maxQuantity" disabled={isPending} min="1" max="100000" step="1" defaultValue={ticket.maxQuantity ?? ''} placeholder="Nelimitat" className="mimesiss-input min-h-12 md:max-w-xs" />
						<p className="mt-2 text-xs leading-5 text-muted-foreground">
							Câte bilete de acest tip se pot vinde în total. Lasă gol pentru un număr nelimitat.
						</p>
					</div>
					<div className="mt-5">
						<label htmlFor="features" className="mb-2 block text-sm font-semibold text-foreground">
							Caracteristici <span className="text-destructive">*</span>
						</label>
						<input
							id="features"
							type="text"
							name="features"
							required
							disabled={isPending}
							defaultValue={ticket.features.join(', ')}
							className="mimesiss-input min-h-12"
						/>
						<p className="mt-2 text-xs leading-5 text-muted-foreground">
							Separă caracteristicile prin virgulă.
						</p>
					</div>

					<label className="mt-5 flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-border bg-muted/30 px-4 py-3">
						<input type="checkbox" id="workshopAccess" name="workshopAccess" disabled={isPending || entitlementsLocked} aria-describedby={entitlementsLocked ? 'entitlements-locked' : undefined} defaultChecked={ticket.workshopAccess === true} className="h-4 w-4 rounded border-input bg-background accent-primary disabled:opacity-50" />
						<span className="text-sm font-medium text-foreground">
							Permite înscrierea la workshopuri
						</span>
					</label>
					<p className="mt-2 text-xs leading-5 text-muted-foreground">Doar participanții cu un bilet plătit de acest fel își pot alege workshopuri. Conferințele nu cer bilet.</p>
					<div className="mt-5">
						<label htmlFor="extraWorkshops" className="mb-2 block text-sm font-semibold text-foreground">
							Workshopuri suplimentare
						</label>
						<input id="extraWorkshops" type="number" name="extraWorkshops" disabled={isPending || entitlementsLocked} aria-describedby={entitlementsLocked ? 'entitlements-locked' : undefined} min="0" max="5" step="1" defaultValue={ticket.extraWorkshops ?? 0} className="mimesiss-input min-h-12 md:max-w-xs" />
						<p className="mt-2 text-xs leading-5 text-muted-foreground">
							Lasă 0 pentru un bilet obișnuit (2 workshopuri). Peste 0 și fără „Permite înscrierea la workshopuri”, biletul e un supliment: se cumpără doar după biletul de bază. Peste 0 și cu înscriere bifată, e un bilet complet care include direct workshopurile în plus (de exemplu o ofertă cu 3 workshopuri).
						</p>
					</div>
					<label className="mt-5 flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-border bg-muted/30 px-4 py-3">
						<input
							type="checkbox"
							id="enabled"
							name="enabled"
							disabled={isPending}
							defaultChecked={ticket.enabled ?? true}
							className="h-4 w-4 rounded border-input bg-background accent-primary disabled:opacity-50"
						/>
						<span className="text-sm font-medium text-foreground">
							Bilet activ (disponibil pentru cumpărare)
						</span>
					</label>
				</div>

				<div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
					<Link href="/admin/tickets" aria-disabled={isPending} className={`inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-muted/60 px-5 py-2.5 text-sm font-semibold text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isPending ? 'pointer-events-none opacity-50' : ''}`}>
						Anulează
					</Link>
					<button
						type="submit"
						disabled={isPending}
						className="inline-flex min-h-11 items-center justify-center rounded-lg border border-accent/45 bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
					>
						{isPending ? 'Se salvează…' : 'Salvează modificările'}
					</button>
				</div>
			</form>
		</div>
	)
}
