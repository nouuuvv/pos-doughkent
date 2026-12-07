'use client';

import * as React from 'react';
import Link from 'next/link';
import { Lock, LogOut, User, X } from 'lucide-react';
import { useUser } from '@/context/user-context';
import { useScreenLock } from '@/context/screen-lock-context';

const ROLE_LABELS: Record<string, string> = {
  owner: 'Pemilik',
  manager: 'Manajer',
  cashier: 'Kasir',
};

export function AccountMenu({ onSignOut }: { onSignOut: () => void }) {
  const { currentUser, role } = useUser();
  const { lockNow, hasPin } = useScreenLock();
  const [open, setOpen] = React.useState(false);

  const roleLabel = (role && ROLE_LABELS[role]) || 'Staf';
  const rawName = currentUser?.displayName?.trim() || '';
  const displayName = rawName && !rawName.includes('@') ? rawName : roleLabel;
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('') || 'ST';

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Menu akun"
        aria-expanded={open}
        className="flex size-9 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-white"
      >
        {initials}
      </button>

      {open && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-40 bg-black/30 md:bg-transparent"
            onClick={() => setOpen(false)}
          />

          {/* Mobile bottom sheet / Desktop dropdown */}
          <div
            role="menu"
            aria-label="Menu akun"
            className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-line bg-surface pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl md:absolute md:inset-x-auto md:top-11 md:right-0 md:bottom-auto md:w-64 md:rounded-xl md:border md:pb-1"
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
                  {initials}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{displayName}</p>
                  <p className="text-xs text-ink-muted">{roleLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup menu akun"
                className="flex size-9 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle md:hidden"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="p-1.5">
              <Link
                href="/profile"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex h-11 items-center gap-2.5 rounded-lg px-3 text-sm text-ink hover:bg-subtle"
              >
                <User className="size-4 text-ink-muted" />
                Profil Saya
              </Link>

              <button
                type="button"
                role="menuitem"
                disabled={!hasPin}
                title={hasPin ? 'Kunci layar' : 'Atur PIN terlebih dahulu di Profil Saya'}
                onClick={() => {
                  setOpen(false);
                  void lockNow();
                }}
                className="flex h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Lock className="size-4 text-ink-muted" />
                Kunci Layar
              </button>

              <div className="my-1 border-t border-line" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onSignOut();
                }}
                className="flex h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium text-danger hover:bg-danger-soft"
              >
                <LogOut className="size-4" />
                Keluar
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
