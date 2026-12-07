import * as React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/server-user';
import { formatRoleLabel } from '@/lib/auth/roles';
import { getMyPinStatusAction } from '@/app/actions/profile';
import { ProfileView } from '@/components/profile/profile-view';

export const metadata = {
  title: 'Profil Saya | Puri Donuts',
};

export default async function ProfilePage() {
  const session = await getCurrentUser();
  if (!session) redirect('/login');

  const pinStatus = await getMyPinStatusAction();
  const profile = session.profile;

  return (
    <ProfileView
      fullName={session.displayName}
      phone={profile?.phone ?? ''}
      username={profile?.username ?? ''}
      roleLabel={formatRoleLabel(session.role)}
      isOwner={session.role === 'owner'}
      hasPin={pinStatus.has_pin}
      hasPassword={profile?.has_password !== false}
    />
  );
}
