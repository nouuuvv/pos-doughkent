import * as React from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { UserProvider } from '@/context/user-context';
import { StoreSettingsProvider } from '@/context/store-settings-context';
import { ScreenLockProvider } from '@/context/screen-lock-context';
import { PinResetProvider } from '@/context/pin-reset-context';
import { NotificationsProvider } from '@/context/notifications-context';
import { VoidReviewProvider } from '@/context/void-review-context';
import { PrintReceiptProvider } from '@/components/receipt/print-receipt';
import { getCurrentUser } from '@/lib/auth/server-user';
import { createClient } from '@/lib/supabase/server';
import { getStoreSettings } from '@/lib/services/settings-service';
import { loadPermissionMatrix } from '@/lib/auth/server-permissions';
import type { StoreSettings } from '@/types/settings';

export async function AuthenticatedProviders({ children }: { children: React.ReactNode }) {
  const [currentUser, permissionMatrix] = await Promise.all([
    getCurrentUser(),
    loadPermissionMatrix(),
  ]);
  let initialSettings: StoreSettings | null = null;
  let hasPin = false;

  // Counter-privacy lock against customers at the register — not a replacement for the auth session.
  const cookieStore = await cookies();
  const initialLocked = cookieStore.get('screen_locked')?.value === '1';

  try {
    const supabase = await createClient();
    const [{ data: pinStatus }, store] = await Promise.all([
      (
        supabase.rpc as unknown as (
          fn: string
        ) => Promise<{ data: { has_pin: boolean; must_change: boolean } | null }>
      )('my_pin_status'),
      getStoreSettings(supabase),
    ]);
    hasPin = Boolean(pinStatus?.has_pin);
    if (pinStatus?.must_change) {
      redirect('/profile/pin-baru');
    }
    initialSettings = store;
  } catch (err) {
    if (err instanceof Error && err.message === 'NEXT_REDIRECT') throw err;
    initialSettings = null;
  }

  return (
    <UserProvider initialUser={currentUser} initialPermissions={permissionMatrix}>
      <StoreSettingsProvider initialSettings={initialSettings}>
        <PrintReceiptProvider>
          <ScreenLockProvider initialLocked={initialLocked} hasPin={hasPin}>
            <PinResetProvider>
              <NotificationsProvider>
                <VoidReviewProvider>{children}</VoidReviewProvider>
              </NotificationsProvider>
            </PinResetProvider>
          </ScreenLockProvider>
        </PrintReceiptProvider>
      </StoreSettingsProvider>
    </UserProvider>
  );
}
