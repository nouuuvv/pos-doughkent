import * as React from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { OrdersProvider } from '@/context/orders-context';
import { UserProvider } from '@/context/user-context';
import { getCurrentUser } from '@/lib/auth/server-user';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const currentUser = await getCurrentUser();

  return (
    <UserProvider initialUser={currentUser}>
      <OrdersProvider>
        <AppShell>{children}</AppShell>
      </OrdersProvider>
    </UserProvider>
  );
}
