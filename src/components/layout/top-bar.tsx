'use client';

import * as React from 'react';
import { LogOut, Menu } from 'lucide-react';
import { useUser } from '@/context/user-context';

export interface TopBarProps {
  onMenuToggle?: () => void;
}

export function TopBar({ onMenuToggle }: TopBarProps) {
  const { currentUser, role, logout } = useUser();
  const roleLabel = role === 'owner' ? 'Owner' : role === 'manager' ? 'Manajer' : 'Kasir';

  return (
    <header className="sticky top-0 z-30 flex h-14 w-full shrink-0 items-center justify-between border-b border-line bg-surface px-4 md:px-6">
      <div className="flex items-center gap-2 md:hidden">
        <button
          type="button"
          onClick={onMenuToggle}
          aria-label="Buka menu navigasi"
          className="flex size-10 -ml-2 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 cursor-pointer"
        >
          <Menu className="size-5" />
        </button>
        <span className="text-base font-semibold text-ink">Puri Donuts</span>
      </div>

      <div className="ml-auto flex items-center gap-3">
        <div className="text-right leading-tight">
          <p className="text-sm font-medium text-ink">
            {currentUser?.displayName || 'Kasir'}
          </p>
          <p className="text-xs text-ink-muted">{roleLabel}</p>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          aria-label="Keluar"
          title="Keluar"
          className="flex size-10 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/30 cursor-pointer"
        >
          <LogOut className="size-4" />
        </button>
      </div>
    </header>
  );
}
