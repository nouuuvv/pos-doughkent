import * as React from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { AuthenticatedProviders } from '@/components/layout/authenticated-providers';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthenticatedProviders>
      <AppShell>{children}</AppShell>
    </AuthenticatedProviders>
  );
}
