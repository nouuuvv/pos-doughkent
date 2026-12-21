'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Lock, LogOut, ReceiptText, Search, User, X } from 'lucide-react';
import { useUser } from '@/context/user-context';
import { useScreenLock } from '@/context/screen-lock-context';
import { canAccessHref, getHomeMenuItem } from '@/lib/auth/menu';
import { useDismissibleLayer } from '@/lib/hooks/use-dismissible-layer';
import { Z_LAYERS } from '@/lib/ui/layers';
import { NotificationBell } from '@/components/notifications/notification-bell';
import { ThemeToggleButton } from '@/components/theme-toggle-button';

export interface POSHeaderProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
}

export function POSHeader({ searchQuery, onSearchChange }: POSHeaderProps) {
  const { currentUser, role, permissions, logout } = useUser();
  const { hasPin, lockNow } = useScreenLock();
  const homeItem = getHomeMenuItem(role, permissions);
  const canViewOrders = canAccessHref('/orders', role, permissions);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const menuTriggerRef = React.useRef<HTMLButtonElement>(null);
  const menuPanelRef = React.useRef<HTMLDivElement>(null);

  const closeMenu = React.useCallback(() => setMenuOpen(false), []);
  useDismissibleLayer({
    open: menuOpen,
    onClose: closeMenu,
    triggerRef: menuTriggerRef,
    panelRef: menuPanelRef,
  });

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-2 md:gap-3 md:px-4">
      {homeItem && (
        <Link
          href={homeItem.href}
          aria-label={`Ke ${homeItem.label}`}
          title={`Ke ${homeItem.label}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 motion-reduce:transition-none touch-manipulation"
        >
          <ArrowLeft className="size-5" />
        </Link>
      )}

      <span className="hidden shrink-0 text-base font-semibold text-ink sm:inline">
        Puri Donuts
      </span>

      <div className="relative mr-auto max-w-md flex-1">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
        />
        <input
          ref={searchRef}
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Cari produk"
          aria-label="Cari produk"
          className="h-11 w-full rounded-lg border border-line bg-bg pl-9 pr-11 text-base text-ink placeholder:text-ink-faint outline-none transition-colors focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/15 md:text-sm motion-reduce:transition-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Hapus pencarian"
            className="absolute right-0 top-0 flex size-11 items-center justify-center rounded-lg text-ink-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 touch-manipulation"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      <ThemeToggleButton />
      <NotificationBell />

      <button
        type="button"
        disabled={!hasPin}
        onClick={() => void lockNow()}
        title={hasPin ? 'Kunci layar' : 'Atur PIN di Profil dulu'}
        aria-label="Kunci layar"
        className="flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer touch-manipulation"
      >
        <Lock className="size-4" />
      </button>

      <div className="relative shrink-0">
        <button
          ref={menuTriggerRef}
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Menu pengguna"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className="flex size-11 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 motion-reduce:transition-none touch-manipulation"
        >
          <User className="size-5" />
        </button>

        {menuOpen && (
          <div
            ref={menuPanelRef}
            role="menu"
            className={`absolute right-0 top-12 ${Z_LAYERS.popover} w-52 rounded-lg border border-line bg-surface p-1 shadow-lg`}
          >
            <div className="border-b border-line px-3 py-2">
              <p className="truncate text-sm font-medium text-ink">
                {currentUser?.displayName || 'Kasir'}
              </p>
            </div>
            <Link
              href="/profile"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm text-ink hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 touch-manipulation"
            >
              <User className="size-4 text-ink-muted" />
              <span>Profil Saya</span>
            </Link>
            {canViewOrders && (
              <Link
                href="/orders"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm text-ink hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 touch-manipulation"
              >
                <ReceiptText className="size-4 text-ink-muted" />
                <span>Transaksi</span>
              </Link>
            )}
            <button
              type="button"
              role="menuitem"
              disabled={!hasPin}
              title={hasPin ? 'Kunci layar' : 'Atur PIN di Profil dulu'}
              onClick={() => {
                setMenuOpen(false);
                void lockNow();
              }}
              className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer touch-manipulation"
            >
              <Lock className="size-4 text-ink-muted" />
              <span>Kunci Layar</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                void logout();
              }}
              className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-danger hover:bg-danger-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/30 touch-manipulation"
            >
              <LogOut className="size-4" />
              <span>Keluar</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
