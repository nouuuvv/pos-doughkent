'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Download, Lock, LogOut, User, X } from 'lucide-react';
import { useUser } from '@/context/user-context';
import { useScreenLock } from '@/context/screen-lock-context';
import { usePwaInstall } from '@/context/pwa-install-context';
import { ThemeSegmented } from '@/components/theme-segmented';
import { Z_LAYERS } from '@/lib/ui/layers';

const ROLE_LABELS: Record<string, string> = {
  owner: 'Pemilik',
  manager: 'Manajer',
  cashier: 'Kasir',
};

export function AccountMenu({ onSignOut }: { onSignOut: () => void }) {
  const { currentUser, role } = useUser();
  const { lockNow, hasPin } = useScreenLock();
  const { canInstall, triggerInstall } = usePwaInstall();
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

  const menuItems = (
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

      {canInstall && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setOpen(false);
            void triggerInstall();
          }}
          className="flex h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-ink hover:bg-subtle"
        >
          <Download className="size-4 text-accent" />
          Pasang aplikasi
        </button>
      )}

      <div className="my-1 border-t border-line" />

      <div className="px-3 py-2">
        <ThemeSegmented />
      </div>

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
  );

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

      {/* Desktop dropdown */}
      {open && (
        <div className="hidden md:block">
          <div
            className={`fixed inset-0 ${Z_LAYERS.popover}`}
            onClick={() => setOpen(false)}
          />
          <div
            role="menu"
            aria-label="Menu akun"
            className={`absolute top-11 right-0 ${Z_LAYERS.popover} w-64 rounded-xl border border-line bg-surface pb-1 shadow-xl`}
          >
            <div className="flex items-center gap-3 border-b border-line px-4 py-3">
              <div className="flex size-10 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{displayName}</p>
                <p className="text-xs text-ink-muted">{roleLabel}</p>
              </div>
            </div>
            {menuItems}
          </div>
        </div>
      )}

      {/* Mobile bottom sheet rendered in a portal above TopBar & MobileTabBar */}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className={`fixed inset-0 ${Z_LAYERS.dialog} flex items-end md:hidden`}>
            <div
              aria-hidden="true"
              className="fixed inset-0 bg-black/40"
              onClick={() => setOpen(false)}
            />
            <div
              role="menu"
              aria-label="Menu akun"
              className="relative z-10 max-h-[85dvh] w-full overflow-y-auto rounded-t-2xl border-t border-line bg-surface pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl"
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
                  className="flex size-9 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle"
                >
                  <X className="size-4" />
                </button>
              </div>
              {menuItems}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
