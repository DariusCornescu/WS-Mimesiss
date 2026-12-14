'use client';

import { useId, useMemo, useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { FaCheck } from 'react-icons/fa';
import type { Workshop } from '@/types/models';
import Sheet from '@/components/ui/Sheet';
import FilterChips from '@/components/workshops/FilterChips';
import SeatMeter from '@/components/workshops/SeatMeter';
import { WorkshopRegistrationButton } from '@/components/WorkshopRegistrationButton';
import { useAppSettings } from '@/contexts/AppSettingsContext';
import { useNow } from '@/components/ui/Countdown';
import { workshopChoiceOpen } from '@/lib/workshop-choice';
import { choiceLabel, dateBlock, FEED_FILTERS, filterFeed, type FeedFilter } from '@/lib/workshop-feed';

// The serialised shape WorkshopList hands over: dates as ISO strings.
export type ExtendedWorkshop = {
	_id: string;
	id?: string;
	isRegistered: boolean;
} & Omit<Workshop, 'date' | 'createdAt' | 'updatedAt' | '_id' | 'id'> & {
	date: string | null;
	createdAt: string | null;
	updatedAt: string | null;
};

interface WorkshopListClientProps {
	initialWorkshops: ExtendedWorkshop[];
	/** Shows the "Ale mele" filter only to someone who can have registrations. */
	isSignedIn: boolean;
	/** Holds a ticket with workshop access. */
	holdsTicket: boolean;
	/** Workshops the viewer's ticket and add-ons allow; 0 without a ticket. */
	allowedWorkshops: number;
	/** Server time in epoch seconds, used until the browser clock is known. */
	renderedAt: number;
}

const typeLabel = (wsType: ExtendedWorkshop['wsType']) => (wsType === 'conferinta' ? 'Conferință' : 'Workshop');

function toWorkshop(workshop: ExtendedWorkshop): Workshop {
	return {
		_id: workshop._id,
		id: workshop._id,
		title: workshop.title,
		description: workshop.description,
		date: workshop.date ?? '',
		time: workshop.time,
		location: workshop.location,
		maxParticipants: workshop.maxParticipants,
		currentParticipants: workshop.currentParticipants,
		instructor: workshop.instructor,
		status: workshop.status,
		wsType: workshop.wsType,
		url: workshop.url,
	};
}

/** Day, month and hour stacked on the left of a card. */
function TimeBlock({ date, time }: { date: string | null; time?: string }) {
	const block = dateBlock(date);
	return (
		<div className="flex w-14 shrink-0 flex-col items-center rounded-lg border border-border bg-background py-2 text-center">
			{block ? (
				<>
					<span className="text-xl font-semibold leading-none tabular-nums text-foreground">{block.day}</span>
					<span className="mt-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{block.month}</span>
				</>
			) : (
				<span className="text-xs text-muted-foreground">Dată în curând</span>
			)}
			{time && <span className="mt-1.5 border-t border-border pt-1.5 text-xs font-semibold tabular-nums text-foreground">{time}</span>}
		</div>
	);
}

function RegisteredChip() {
	return (
		<span className="status-chip shrink-0 border border-success/40 bg-success/10 text-foreground">
			<FaCheck className="h-2.5 w-2.5 text-success" aria-hidden="true" />
			Înscris
		</span>
	);
}

function WorkshopCard({ workshop, onOpen }: { workshop: ExtendedWorkshop; onOpen: (id: string) => void }) {
	const href = `/congres/workshops/${workshop._id}`;
	const block = dateBlock(workshop.date);

	function open(event: MouseEvent<HTMLAnchorElement>) {
		// Let new-tab and new-window clicks reach the full page.
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		onOpen(workshop._id);
	}

	return (
		<li>
			<Link
				href={href}
				onClick={open}
				aria-haspopup="dialog"
				className="flex h-full gap-3 rounded-xl border border-border bg-card p-3 text-card-foreground transition-colors hover:border-accent/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:p-4"
			>
				<TimeBlock date={workshop.date} time={workshop.time} />
				<div className="flex min-w-0 flex-1 flex-col gap-1">
					<div className="flex items-start justify-between gap-2">
						<h3 className="text-base font-semibold leading-snug tracking-normal text-foreground">{workshop.title}</h3>
						{workshop.isRegistered && <RegisteredChip />}
					</div>
					{block && <span className="sr-only">{block.full}</span>}
					<p className="text-sm text-muted-foreground">
						<span className="font-medium text-foreground/80">{typeLabel(workshop.wsType)}</span>
						{workshop.instructor && <> · {workshop.instructor}</>}
					</p>
					{workshop.location && <p className="truncate text-sm text-muted-foreground">{workshop.location}</p>}
					<div className="mt-auto pt-2">
						{workshop.wsType === 'workshop' ? (
							<SeatMeter currentParticipants={workshop.currentParticipants} maxParticipants={workshop.maxParticipants} />
						) : (
							<p className="text-xs text-muted-foreground">Locuri nelimitate</p>
						)}
					</div>
				</div>
			</Link>
		</li>
	);
}

function DetailRow({ label, value }: { label: string; value?: string }) {
	return (
		<div className="flex gap-4 py-2.5">
			<dt className="w-24 shrink-0 text-sm text-muted-foreground">{label}</dt>
			<dd className="min-w-0 text-sm font-medium text-foreground">{value || 'De stabilit'}</dd>
		</div>
	);
}

export default function WorkshopListClient({ initialWorkshops, isSignedIn, holdsTicket, allowedWorkshops, renderedAt }: WorkshopListClientProps) {
	const [query, setQuery] = useState('');
	const [filter, setFilter] = useState<FeedFilter>('all');
	const [openId, setOpenId] = useState<string | null>(null);
	// Kept after closing, so the sheet keeps its content while it slides out.
	const [shownId, setShownId] = useState<string | null>(null);
	const searchId = useId();
	const resultsId = useId();
	const settings = useAppSettings();
	const now = (useNow() ?? renderedAt) * 1000;

	const filters = useMemo(() => FEED_FILTERS.filter(option => option.value !== 'mine' || isSignedIn), [isSignedIn]);
	const visible = useMemo(() => filterFeed(initialWorkshops, filter, query), [initialWorkshops, filter, query]);
	// Looked up in the full list, so the sheet stays open when a cancellation
	// takes the workshop out of "Ale mele"; fresh props arrive after a refresh.
	const selected = shownId ? initialWorkshops.find(workshop => workshop._id === shownId) ?? null : null;

	function openSheet(id: string) {
		setShownId(id);
		setOpenId(id);
	}

	const chosen = initialWorkshops.filter(workshop => workshop.wsType === 'workshop' && workshop.isRegistered).length;
	const showChoice = holdsTicket && allowedWorkshops > 0 && workshopChoiceOpen(settings, true, now);

	function reset() {
		setFilter('all');
		setQuery('');
	}

	return (
		<>
			<div className="sticky top-[var(--header-h)] z-10 -mx-5 mb-4 space-y-3 border-b border-border bg-background px-5 pb-3 pt-3">
				{showChoice && (
					<p role="status" className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2 text-sm" data-complete={chosen >= allowedWorkshops ? '' : undefined}>
						<span className="font-semibold text-foreground">{choiceLabel(chosen, allowedWorkshops)}</span>
						<span className="text-muted-foreground">
							{chosen >= allowedWorkshops ? 'Ai ales tot' : `Mai poți alege ${allowedWorkshops - chosen}`}
						</span>
					</p>
				)}
				<div>
					<label htmlFor={searchId} className="sr-only">Caută o activitate</label>
					<input
						id={searchId}
						type="search"
						inputMode="search"
						enterKeyHint="search"
						autoComplete="off"
						placeholder="Caută după titlu, instructor sau sală"
						aria-describedby={resultsId}
						value={query}
						onChange={event => setQuery(event.target.value)}
						className="field"
					/>
				</div>
				<FilterChips label="Filtrează activitățile" options={filters} value={filter} onChange={setFilter} />
			</div>

			<p id={resultsId} role="status" className="mb-3 text-sm text-muted-foreground">
				{visible.length === 1 ? '1 activitate' : `${visible.length} activități`}
			</p>

			{visible.length === 0 ? (
				<div className="rounded-xl border border-dashed border-border px-4 py-10 text-center">
					<p className="text-base text-foreground">Nicio activitate pentru filtrele alese.</p>
					<button type="button" onClick={reset} className="btn-ghost mt-3 text-sm">Arată toate activitățile</button>
				</div>
			) : (
				<ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
					{visible.map(workshop => <WorkshopCard key={workshop._id} workshop={workshop} onOpen={openSheet} />)}
				</ul>
			)}

			<Sheet
				open={openId !== null && selected !== null}
				onClose={() => setOpenId(null)}
				title={selected?.title ?? ''}
				description={selected ? [typeLabel(selected.wsType), selected.instructor].filter(Boolean).join(' · ') : undefined}
				footer={selected && (
					<WorkshopRegistrationButton
						key={selected._id}
						workshop={toWorkshop(selected)}
						isRegistered={selected.isRegistered}
						renderedAt={renderedAt}
						holdsTicket={holdsTicket}
					/>
				)}
			>
				{selected && (
					<div className="space-y-4">
						<dl className="divide-y divide-border rounded-lg border border-border px-3">
							<DetailRow label="Data" value={dateBlock(selected.date)?.full} />
							<DetailRow label="Ora" value={selected.time} />
							<DetailRow label="Locația" value={selected.location} />
							<DetailRow label="Instructor" value={selected.instructor} />
						</dl>
						{selected.wsType === 'workshop' ? (
							<SeatMeter currentParticipants={selected.currentParticipants} maxParticipants={selected.maxParticipants} />
						) : (
							<p className="text-sm text-muted-foreground">Locuri nelimitate · {selected.currentParticipants} {selected.currentParticipants === 1 ? 'participant înscris' : 'participanți înscriși'}</p>
						)}
						{selected.description && <p className="whitespace-pre-line text-sm leading-6 text-foreground">{selected.description}</p>}
						<Link href={`/congres/workshops/${selected._id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline underline-offset-4">
							Pagina completă a activității
						</Link>
					</div>
				)}
			</Sheet>
		</>
	);
}
