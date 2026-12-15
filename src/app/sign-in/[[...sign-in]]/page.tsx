import { SignIn } from '@clerk/nextjs'
import AuthShell from '@/components/auth/AuthShell'
import { completeProfileUrl, RETURN_PARAM } from '@/lib/return-to'

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const after = completeProfileUrl((await searchParams)[RETURN_PARAM])
  return (
    <AuthShell card={false}>
      <SignIn forceRedirectUrl={after} signUpForceRedirectUrl={after} />
    </AuthShell>
  )
}
