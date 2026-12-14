
import Link from 'next/link';
import { FaUser, FaCalendarCheck, FaQrcode } from 'react-icons/fa';
import { getUser } from '@/app/dashboard/profile/actions';
import connectDB from '@/lib/mongodb';
import { Registration, Workshop } from '@/models';
import AttendanceToggle from '@/components/AttendanceToggle';
import { requireRoleOrRedirect } from '@/lib/auth';
import { getActiveEdition } from '@/lib/editions';
import { orderForAttendance } from '@/lib/attendance-order';
import { currentEpochSeconds } from '@/lib/path-project';

export default async function AttendancePage({ params }: { params: Promise<{ userId: string }> }) {
	const { userId } = await params;

	const staff = await requireRoleOrRedirect('admin', 'moderator');

	// Fetch user data from database
	const user = await getUser(userId);

	if (!user) {
		return (
			<div className="container mx-auto py-8">
				<div className="mimesiss-card p-6">
					<div className="text-center text-destructive">
						Utilizatorul nu a fost găsit. Vă rugăm să încercați din nou.
					</div>
				</div>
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

	return (
		<div className="container mx-auto py-8">
			<div className="mb-8">
				<h1 className="text-3xl font-bold mb-4">Confirmare Prezență</h1>

				{/* User Info Card */}
				<div className="mimesiss-card p-6 mb-6">
					<h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
						<FaUser className="text-accent" />
						Informații Utilizator
					</h2>
					<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
						<div>
							<p className="font-semibold text-muted-foreground">Nume:</p>
							<p className="text-foreground">{user.firstName} {user.lastName}</p>
						</div>
						<div>
							<p className="font-semibold text-muted-foreground">Email:</p>
							<p className="text-foreground">{user.email}</p>
						</div>
						<div>
							<p className="font-semibold text-muted-foreground">Tip Utilizator:</p>
							<span className="inline-block bg-muted text-foreground px-2 py-1 rounded text-sm">
								{user.userType}
							</span>
						</div>
					</div>
				</div>

				{/* Registrations */}
				<div className="space-y-4">
					<h2 className="text-2xl font-semibold flex items-center gap-2">
						<FaCalendarCheck className="text-accent" />
						Înnregistrări Workshop-uri
					</h2>

					{ordered.length === 0 ? (
						<div className="mimesiss-card p-6">
							<div className="text-center text-muted-foreground">
								Nu au fost găsite înregistrări la activitățile ediției curente.
							</div>
						</div>
					) : (
						ordered.map(({ item: registration, today, live }) => (
							<div key={registration._id} className={`mimesiss-card border-l-4 ${live ? 'border-l-accent ring-2 ring-accent/40' : today ? 'border-l-primary' : 'border-l-border'}`}>
								<div className="p-6">
									<div className="mb-4">
										<div className="flex justify-between items-start mb-3">
											<div>
												{(live || today) && (
													<span className="mb-2 inline-block rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">
														{live ? 'În desfășurare acum' : 'Azi'}
													</span>
												)}
												<h3 className="text-lg font-semibold mb-2 text-foreground">
													{registration.workshop.title}
												</h3>
												<div className="text-sm text-muted-foreground space-y-1">
													<p>Tip: {registration.workshop.wsType}</p>
													<p>Data: {new Date(registration.workshop.date).toLocaleDateString('ro-RO')}</p>
													<p>Ora: {registration.workshop.time}</p>
													<p>Locația: {registration.workshop.location}</p>
													<p>Instructor: {registration.workshop.instructor}</p>

												</div>
											</div>
											<div className="flex flex-col items-end gap-2">
												<span className={`inline-block px-2 py-1 rounded text-sm ${registration.attendance.confirmed
														? 'bg-primary/10 text-accent border border-primary/20'
														: 'bg-muted text-muted-foreground'
													}`}>
													{registration.attendance.confirmed ? 'Prezent' : 'Neconfirmat'}
												</span>
											</div>
										</div>
									</div>

									<AttendanceToggle
										registrationId={registration._id}
										userId={userId}
										initialStatus={registration.attendance.confirmed}
										confirmedAt={registration.attendance.confirmedAt?.toString()}
										canRevoke={staff.role === 'admin'}
									/>
								</div>
							</div>
						))
					)}
				</div>
			</div>

			{/* Next participant: keep the scanner one tap away on a phone */}
			<div className="sticky bottom-4 z-10 flex justify-center">
				<Link
					href="/dashboard/moderator/scan"
					className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground shadow-lg transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
				>
					<FaQrcode aria-hidden="true" />
					Scanează următorul
				</Link>
			</div>
		</div>
	);
}
