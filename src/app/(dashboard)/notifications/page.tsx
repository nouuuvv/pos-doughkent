import * as React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/server-user';
import { NotificationsPageView } from '@/components/notifications/notifications-page-view';

export const metadata = {
  title: 'Notifikasi | Puri Donuts',
};

export default async function NotificationsPage() {
  const session = await getCurrentUser();
  if (!session) redirect('/login');
  return <NotificationsPageView />;
}
