import Link from 'next/link';
import { FaArrowLeft } from 'react-icons/fa';
import { getUser } from '@/app/dashboard/profile/actions';
import connectDB from '@/lib/mongodb';
import { Registration, Workshop } from '@/models';
import AttendanceToggle from '@/components/AttendanceToggle';
import AttendeePayments from '@/components/moderator/AttendeePayments';
import { requireRoleOrRedirect } from '@/lib/auth';
import { getActiveEdition } from '@/lib/editions';
import { orderForAttendance } from '@/lib/attendance-order';
import { currentEpochSeconds } from '@/lib/path-project';

const dayFormat = new Intl.DateTimeFormat('ro-RO', {
	timeZone: 'Europe/Bucharest', weekday: 'short', day: 'numeric', month: 'short',
});

function BackToScanner() {
	return (
		<Link href="/dashboard/moderator/scan" aria-label="Înapoi la scanare" className="btn-icon -ml-2 text-muted-foreground">
			<FaArrowLeft aria-hidden="true" />
		</Link>
	);
}

export default async function AttendancePage({ params }: { params: Promise<{ userId: string }> }) {
	const { userId } = await params;

	const staff = await requireRoleOrRedirect('admin', 'moderator');

	// Fetch user data from database
	const user = await getUser(userId);

	if (!user) {
		return (
			<div className="mx-auto max-w-2xl space-y-4">
				<div className="flex items-center gap-1">
					<BackToScanner />
					<h1 className="text-lg font-semibold tracking-tight">Confirmă prezența</h1>
				</div>
				<div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-5">
					<p className="font-semibold text-destructive">Participant negăsit</p>
					<p className="mt-1 text-sm text-foreground">Codul nu corespunde niciunui cont. Scanați din nou sau căutați după nume.</p>
				</div>
				<Link href="/dashboard/moderator/scan" className="btn-primary h-14 w-full">Înapoi la scanare</Link>
			</div>
		);
	}

	// Fetch registrations and workshops separately - much simpler
	await connectDB();
	const registrations = await Registration.find({ userId: user.clerkId }).lean();

	// Get all workshop IDs from registrations
	const workshopIds = registrations.map((reg) => reg.workshopId);

	// Only what can be attended now: active workshops of the current edition.
	const activeEdition = await getActiveEdition();
	const workshops = await Workshop.find({
		_id: { $in: workshopIds },
		status: 'active',
		...(activeEdition ? { editionId: activeEdition._id } : {}),
	}).lean();

	// Create a workshop lookup map
	const workshopMap = Object.fromEntries(
		workshops.map(workshop => [String(workshop._id), workshop])
	);

	// Combine registrations with workshops, today's (and the one running now) first
	const ordered = orderForAttendance(
		registrations
			.filter((reg) => workshopMap[reg.workshopId])
			.map((reg) => ({
				...reg,
				_id: String(reg._id),
				workshop: workshopMap[reg.workshopId],
				date: workshopMap[reg.workshopId].date,
				time: workshopMap[reg.workshopId].time,
				attendance: reg.attendance || { confirmed: false }
			})),
		new Date(currentEpochSeconds() * 1000),
	);

	const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email;

	return (
		<div className="mx-auto max-w-2xl space-y-5">
			<div className="flex items-center gap-1">
				<BackToScanner />
				<p className="text-sm font-medium text-muted-foreground">Confirmă prezența</p>
			</div>

			{/* Who is at the door */}
			<section aria-labelledby="attendee-name" className="rounded-xl border border-border bg-card p-4 sm:p-5">
				<h1 id="attendee-name" className="break-words text-xl font-semibold leading-tight text-foreground sm:text-2xl">{name}</h1>
				{user.email && user.email !== name && (
					<p className="mt-1 break-all text-sm text-muted-foreground">{user.email}</p>
				)}
				{user.userType && (
					<span className="status-chip mt-3 bg-muted capitalize text-foreground">{user.userType}</span>
				)}
			</section>

			<AttendeePayments clerkId={user.clerkId} />

			<section aria-labelledby="attendee-workshops" className="space-y-3">
				<div className="flex items-baseline justify-between gap-3">
					<h2 id="attendee-workshops" className="text-base font-semibold text-foreground">Workshopuri</h2>
					{ordered.length > 0 && (
						<p className="text-sm tabular-nums text-muted-foreground">
							{ordered.length === 1 ? '1 înscriere' : `${ordered.length} înscrieri`}
						</p>
					)}
				</div>

				{ordered.length === 0 ? (
					<p className="rounded-xl border border-border bg-card p-5 text-center text-sm text-muted-foreground">
						Nu au fost găsite înregistrări la activitățile ediției curente.
					</p>
				) : (
					<ul className="space-y-3">
						{ordered.map(({ item: registration, today, live }) => {
							const workshop = registration.workshop;
							const when = [workshop.date ? dayFormat.format(new Date(workshop.date)) : null, workshop.time].filter(Boolean).join(' · ');
							return (
								<li
									key={registration._id}
									data-state={live ? 'live' : today ? 'today' : undefined}
									className={`rounded-xl border bg-card p-4 sm:p-5 ${live ? 'border-accent' : 'border-border'}`}
								>
									{(live || today) && (
										<span className={`status-chip mb-2 ${live ? 'bg-accent text-accent-foreground' : 'bg-accent/15 text-accent'}`}>
											{live ? 'În desfășurare acum' : 'Azi'}
										</span>
									)}
									<h3 className="break-words text-base font-semibold leading-snug text-foreground">{workshop.title}</h3>
									<dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
										{when && (
											<>
												<dt className="text-muted-foreground">Când</dt>
												<dd className="min-w-0 text-foreground">{when}</dd>
											</>
										)}
										{workshop.location && (
											<>
												<dt className="text-muted-foreground">Unde</dt>
												<dd className="min-w-0 break-words text-foreground">{workshop.location}</dd>
											</>
										)}
										{workshop.instructor && (
											<>
												<dt className="text-muted-foreground">Instructor</dt>
												<dd className="min-w-0 break-words text-foreground">{workshop.instructor}</dd>
											</>
										)}
										{workshop.wsType && (
											<>
												<dt className="text-muted-foreground">Tip</dt>
												<dd className="min-w-0 capitalize text-foreground">{workshop.wsType}</dd>
											</>
										)}
									</dl>

									<div className="mt-4 border-t border-border pt-4">
										<AttendanceToggle
											registrationId={registration._id}
											userId={userId}
											initialStatus={registration.attendance.confirmed}
											confirmedAt={registration.attendance.confirmedAt?.toString()}
											canRevoke={staff.role === 'admin'}
										/>
									</div>
								</li>
							);
						})}
					</ul>
				)}
			</section>

			{/* Next participant: the scanner stays one tap away, above the tab bar. */}
			<div className="sticky bottom-[calc(var(--tabbar-h)+0.75rem)] z-10 pt-1">
				<Link href="/dashboard/moderator/scan" className="btn-secondary w-full shadow-lg sm:w-auto">
					Scanează următorul
				</Link>
			</div>
		</div>
	);
}
