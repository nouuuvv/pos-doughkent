import * as React from 'react';
import { UserProvider } from '@/context/user-context';
import { StoreSettingsProvider } from '@/context/store-settings-context';
import { PrintReceiptProvider } from '@/components/receipt/print-receipt';
import { getCurrentUser } from '@/lib/auth/server-user';
import { createClient } from '@/lib/supabase/server';
import { getStoreSettings } from '@/lib/services/settings-service';
import type { StoreSettings } from '@/types/settings';

export async function AuthenticatedProviders({ children }: { children: React.ReactNode }) {
  const currentUser = await getCurrentUser();
  let initialSettings: StoreSettings | null = null;

  try {
    const supabase = await createClient();
    initialSettings = await getStoreSettings(supabase);
  } catch {
    initialSettings = null;
  }

  return (
    <UserProvider initialUser={currentUser}>
      <StoreSettingsProvider initialSettings={initialSettings}>
        <PrintReceiptProvider>{children}</PrintReceiptProvider>
      </StoreSettingsProvider>
    </UserProvider>
  );
}
