'use client'

import { useClerk } from '@clerk/nextjs'
import { FaSignOutAlt } from 'react-icons/fa'
import { writeStaffHint } from '@/lib/staff-hint'

export default function SignOutButton({ className = '' }: { className?: string }) {
	const { signOut } = useClerk()

	const handleSignOut = async () => {
		try {
			writeStaffHint(false)
			await signOut()
		} catch (error) {
			console.error('Error signing out:', error)
		}
	}

	return (
		<button
			onClick={handleSignOut}
			className={`flex min-h-11 items-center px-3 py-2 text-sm font-medium rounded-md text-destructive hover:bg-destructive/10 transition-colors ${className}`}
			type='button'
		>
			<FaSignOutAlt aria-hidden="true" className="h-4 w-4" />
			<span className="ml-2">Ieșire din cont</span>
		</button>
	)
}
