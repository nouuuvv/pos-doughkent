import * as React from 'react';
import { AuthenticatedProviders } from '@/components/layout/authenticated-providers';

export default function POSLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AuthenticatedProviders>{children}</AuthenticatedProviders>;
}
