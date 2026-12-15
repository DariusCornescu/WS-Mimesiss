import { NextRequest } from 'next/server';
import { currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { syncUserWithDatabase } from '@/lib/auth';
import connectDB from '@/lib/mongodb';
import { loginUrl } from '@/lib/return-to';

export async function GET(
	req: NextRequest,
	{ params }: { params: Promise<{ userId: string }> }
) {
	const { userId } = await params;
	if (!/^[A-Za-z0-9_-]{1,128}$/.test(userId)) {
		redirect('/dashboard');
	}
	const currentUserData = await currentUser();
	const returnTo = `/qr/${encodeURIComponent(userId)}`;

	// Staff scanning while signed out (expired session, another browser) sign
	// in and come straight back here for the role check.
	if (!currentUserData) {
		redirect(loginUrl(returnTo));
	}
	await connectDB();

	const userData = await syncUserWithDatabase(currentUserData, { returnTo });

	if (!userData) {
		// If user not found, redirect to sign-in
		redirect('/auth/login');
	}

	const isModerator = userData.role === 'moderator';

	if (isModerator) {
		// Moderator: redirect to moderator attendance page
		redirect(`/dashboard/moderator/attendance/${encodeURIComponent(userId)}`);
	}

	// Check if current user is admin
	const isAdmin = userData.role === 'admin';

	if (isAdmin) {
		// Admin: redirect to attendance confirmation page
		redirect(`/admin/attendance/${encodeURIComponent(userId)}`);
	} else {
		// Regular user: redirect to their profile
		redirect('/congres/program');
	}
}