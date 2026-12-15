'use client'

import { useMongoUser } from '@/hooks/useMongoUser';
import ProfileHeader from '@/components/ProfileHeader';
import ProfileForm from '@/components/ProfileForm';
import AccountInfo from '@/components/dashboard/AccountInfo';
import LoadingSpinner from '@/components/LoadingSpinner';

export default function ProfilePage() {
  const { user: mongoUser, isLoading: isMongoUserLoading, error: mongoUserError, refetch } = useMongoUser();

  // Only before the first load: a refetch after saving must not unmount the
  // form and its success message.
  if (isMongoUserLoading && !mongoUser) {
    return <LoadingSpinner text="Se încarcă profilul..." />;
  }

  if (!mongoUser && mongoUserError) {
    console.error('Error loading MongoDB user data:', mongoUserError);
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div role="alert" className="mb-4 text-destructive">Eroare la încărcarea datelor</div>
          <button
            type='button'
            onClick={() => refetch()}
            className="btn-primary"
          >
            Încearcă din nou
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ProfileHeader />
      <ProfileForm mongoUser={mongoUser} onSaved={refetch} />
      {mongoUser && <AccountInfo userType={mongoUser.userType} />}
    </div>
  );
}
