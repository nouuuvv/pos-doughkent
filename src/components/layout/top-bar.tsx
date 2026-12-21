'use client';

import * as React from 'react';
import { useUser } from '@/context/user-context';
import { useStoreSettings } from '@/context/store-settings-context';
import { NotificationBell } from '@/components/notifications/notification-bell';
import { ThemeToggleButton } from '@/components/theme-toggle-button';
import { AccountMenu } from './account-menu';

export function TopBar() {
  const { logout } = useUser();
  const settings = useStoreSettings();
  const storeName = settings?.store_name?.trim() || 'Puri Donuts';

  return (
    <header className="sticky top-0 z-30 flex h-14 w-full shrink-0 items-center justify-between border-b border-line bg-surface px-4 md:h-16 md:px-6">
      <div className="flex min-w-0 items-center gap-2.5 md:hidden">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-xs font-semibold text-on-accent">
          PD
        </div>
        <span className="truncate text-base font-semibold text-ink">{storeName}</span>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <ThemeToggleButton />
        <NotificationBell />
        <AccountMenu onSignOut={() => void logout()} />
      </div>
    </header>
  );
}
