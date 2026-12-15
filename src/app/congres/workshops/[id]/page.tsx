import { getWorkshopById } from "../actions";
import HeaderContent from "@/components/ui/HeaderContent";
import { WorkshopRegistrationButton } from "@/components/WorkshopRegistrationButton";
import type { Workshop } from "@/types/models";
import { FaInfoCircle, FaInstagram } from 'react-icons/fa';
import SeatMeter from "@/components/workshops/SeatMeter";
import { getIsRegisteredForWorkshop } from "../actions";
import { Metadata } from 'next';
import { InstagramPost } from "@/components/InstagramPost";
import { notFound } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { getAppSettings } from "@/lib/settings";
import { getActiveEdition } from "@/lib/editions";
import { holdsWorkshopTicket } from "@/lib/registration";
import { currentEpochSeconds } from "@/lib/path-project";

/**
 * A workshop is public while the list is published, it belongs to the active
 * edition and it is still active. Anything else is shown only to the people
 * already registered for it, read-only.
 */
async function isPublished(workshop: Workshop & { editionId?: unknown }): Promise<boolean> {
	const [settings, edition] = await Promise.all([getAppSettings(), getActiveEdition()]);
	return Boolean(settings.workshopVisibleToPublic && edition
		&& String(workshop.editionId ?? '') === edition._id && workshop.status === 'active');
}

// Generate dynamic metadata for SEO
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
	const { id } = await params;
	const workshop = await getWorkshopById(id) as Workshop | null;

	if (!workshop || !(await isPublished(workshop))) {
		return {
			title: 'Workshop negăsit - MIMESISS 2025',
			description: 'Workshop-ul căutat nu există.',
			robots: { index: false, follow: false },
		};
	}

	const wType = workshop.wsType === 'workshop' ? 'Workshop' :
		workshop.wsType === 'conferinta' ? 'Conferință' : workshop.wsType;

	const formatDate = (value?: Date | string) => {
		if (!value) return "";
		const d = value instanceof Date ? value : new Date(value);
		return new Intl.DateTimeFormat('ro-RO', { dateStyle: "long" }).format(d);
	};

	const isConference = workshop.wsType === 'conferinta';
	const availableSpots = isConference ? 'nelimitate' : (workshop.maxParticipants - workshop.currentParticipants).toString();
	const workshopDate = workshop.date ? formatDate(workshop.date) : "Data va fi anunțată";

	return {
		title: `${workshop.title} - ${wType} MIMESISS 2025`,
		description: `${workshop.description} | ${workshopDate} | ${isConference ? 'Locuri nelimitate' : `${availableSpots} locuri disponibile`} | Instructor: ${workshop.instructor || 'Va fi anunțat'}`,
		keywords: [
			'MIMESISS 2025',
			'congres medical',
			'workshop medical',
			workshop.title,
			workshop.wsType,
			'student medicină',
			'București',
			'conferință medicală',
		],
		robots: {
			index: true,
			follow: true,
		},
	};
}

function formatDate(value?: Date | string) {
	if (!value) return "—";
	const d = value instanceof Date ? value : new Date(value);
	return new Intl.DateTimeFormat('ro-RO', { dateStyle: "long", timeZone: 'Europe/Bucharest' }).format(d);
}

export default async function WorkshopPage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;

	const workshop = (await getWorkshopById(id)) as Workshop | null;

	if (!workshop) {
		return (
			<div className="min-h-screen bg-background flex items-center justify-center">
				<div className="mimesiss-card p-8 text-center">
					<FaInfoCircle className="mx-auto h-16 w-16 text-muted-foreground mb-4" />
					<h1 className="text-2xl font-bold text-foreground mb-2">Workshop negăsit</h1>
					<p className="text-muted-foreground">Workshop-ul căutat nu există sau a fost șters.</p>
				</div>
			</div>
		);
	}

	// Serialize the workshop data for client components
	const wsJSON = JSON.parse(JSON.stringify(workshop));

	const [isRegistered, published, { userId }] = await Promise.all([
		getIsRegisteredForWorkshop(workshop._id?.toString() ?? ''),
		isPublished(workshop),
		auth(),
	]);
	if (!published && !isRegistered) notFound();
	const holdsTicket = userId ? await holdsWorkshopTicket(userId) : false;

	const workshopDate = workshop.date ? new Date(workshop.date) : undefined;
	const isConference = workshop.wsType === 'conferinta';
	const availableSpots = isConference ? Infinity : workshop.maxParticipants - workshop.currentParticipants;
	const isWorkshopFull = !isConference && availableSpots <= 0;

	const wType = workshop.wsType === 'workshop' ? 'Workshop' :
		workshop.wsType === 'conferinta' ? 'Conferință' : workshop.wsType;

	const statusChip = workshop.status === 'active'
		? { label: 'Activ', className: 'border-success/40 bg-success/10' }
		: workshop.status === 'completed'
			? { label: 'Finalizat', className: 'border-border bg-muted' }
			: { label: workshop.status === 'cancelled' ? 'Anulat' : workshop.status, className: 'border-destructive/40 bg-destructive/10' };

	return (
		<>
			<HeaderContent kicker="Congres · Activitate" title={`${wType}: ${workshop.title}`} />
			<div className="mx-auto max-w-3xl space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
				<section aria-labelledby="workshop-summary" className="rounded-xl border border-border bg-card p-4 text-card-foreground sm:p-6">
					<div className="flex flex-wrap items-center gap-2">
						<span className="text-sm font-medium text-muted-foreground">{wType}</span>
						<span className={`status-chip border text-foreground ${statusChip.className}`}>{statusChip.label}</span>
					</div>
					<h2 id="workshop-summary" className="mt-2 text-2xl font-semibold leading-tight text-foreground sm:text-3xl">{workshop.title}</h2>
					{workshop.description && <p className="mt-3 whitespace-pre-line text-base leading-7 text-muted-foreground">{workshop.description}</p>}

					<dl className="mt-5 divide-y divide-border rounded-lg border border-border bg-background px-3 sm:grid sm:grid-cols-2 sm:divide-y-0 sm:px-0">
						{[
							{ label: 'Data', value: workshopDate ? formatDate(workshopDate) : undefined },
							{ label: 'Ora', value: workshop.time },
							{ label: 'Locația', value: workshop.location },
							{ label: 'Instructor', value: workshop.instructor },
						].map(row => (
							<div key={row.label} className="flex gap-4 py-3 sm:flex-col sm:gap-1 sm:px-4">
								<dt className="w-24 shrink-0 text-sm text-muted-foreground">{row.label}</dt>
								<dd className="min-w-0 text-sm font-semibold text-foreground">{row.value || 'De stabilit'}</dd>
							</div>
						))}
					</dl>

					<div className="mt-5">
						<h3 className="mb-2 text-sm font-semibold tracking-normal text-foreground">Locuri</h3>
						{isConference ? (
							<p className="text-sm text-muted-foreground">Locuri nelimitate · {workshop.currentParticipants} {workshop.currentParticipants === 1 ? 'participant înscris' : 'participanți înscriși'}</p>
						) : (
							<>
								<SeatMeter currentParticipants={workshop.currentParticipants} maxParticipants={workshop.maxParticipants} />
								<p className="mt-2 text-xs text-muted-foreground">{workshop.currentParticipants} din {workshop.maxParticipants} locuri ocupate</p>
								{isWorkshopFull && (
									<p className="mt-3 rounded-lg border border-border bg-muted px-3 py-2 text-sm font-medium text-foreground">
										Workshopul este complet. Locurile se pot elibera dacă cineva își anulează înscrierea.
									</p>
								)}
							</>
						)}
					</div>
				</section>

				{workshop.url && (
					<section aria-labelledby="workshop-instagram" className="rounded-xl border border-border bg-card p-4 sm:p-6">
						<h2 id="workshop-instagram" className="mb-4 flex items-center gap-2 text-lg font-semibold text-foreground">
							<FaInstagram aria-hidden="true" />
							Postarea de pe Instagram
						</h2>
						<InstagramPost url={workshop.url || ''} />
					</section>
				)}

				{workshop.location && (
					<section aria-labelledby="workshop-map" className="rounded-xl border border-border bg-card p-4 sm:p-6">
						<h2 id="workshop-map" className="mb-4 text-lg font-semibold text-foreground">Cum ajungi</h2>
						<div className="h-64 overflow-hidden rounded-lg border border-border sm:h-96">
							<iframe
								src={`https://maps.google.com/maps?q=${encodeURIComponent(workshop.location)}&t=&z=15&ie=UTF8&iwloc=&output=embed`}
								width="100%"
								height="100%"
								className="border-0"
								loading="lazy"
								referrerPolicy="no-referrer-when-downgrade"
								title={`Harta: ${workshop.location}`}
							></iframe>
						</div>
					</section>
				)}

				{/* One primary action, pinned above the tab bar while the page scrolls. */}
				<div className="sticky bottom-[var(--tabbar-h)] z-10 -mx-4 border-t border-border bg-background px-4 py-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-t-xl lg:border-x lg:px-6">
					<WorkshopRegistrationButton
						workshop={wsJSON}
						isRegistered={isRegistered}
						renderedAt={currentEpochSeconds()}
						holdsTicket={holdsTicket}
						readOnly={!published}
					/>
				</div>
			</div>
		</>
	);
}
