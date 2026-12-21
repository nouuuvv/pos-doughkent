'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  ChevronRight,
  ClipboardList,
  LayoutDashboard,
  MoreHorizontal,
  Package,
  ReceiptText,
  Settings,
  Store,
  Users,
  X,
} from 'lucide-react';
import { useUser } from '@/context/user-context';
import { useScreenLock } from '@/context/screen-lock-context';
import { useKeyboardOpen } from '@/hooks/use-keyboard-open';
import { buildMobileNav, type MobileNavCounts } from '@/lib/auth/mobile-nav';
import type { MenuKey } from '@/lib/auth/menu';
import { Z_LAYERS } from '@/lib/ui/layers';

const TAB_ICONS: Record<MenuKey | 'more', React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  dashboard: LayoutDashboard,
  pos: Store,
  preorders: ClipboardList,
  orders: ReceiptText,
  customers: Users,
  products: Package,
  reports: BarChart3,
  settings: Settings,
  more: MoreHorizontal,
};

const HIDDEN_ROUTES = ['/pos', '/login', '/profile/pin-baru'];

export function MobileTabBar({ counts }: { counts?: MobileNavCounts }) {
  const pathname = usePathname();
  const { role, permissions } = useUser();
  const { isLocked } = useScreenLock();
  const keyboardOpen = useKeyboardOpen();
  const [moreOpen, setMoreOpen] = React.useState(false);

  const hidden =
    isLocked ||
    keyboardOpen ||
    HIDDEN_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));

  React.useEffect(() => {
    const root = document.documentElement;
    if (hidden) {
      root.style.setProperty('--bottom-nav-h', '0px');
    } else {
      root.style.setProperty('--bottom-nav-h', '4rem');
    }
    return () => {
      root.style.setProperty('--bottom-nav-h', '0px');
    };
  }, [hidden]);

  if (hidden) return null;

  const nav = buildMobileNav(role, permissions, counts);

  const renderItem = (item: (typeof nav.left)[number]) => {
    const Icon = TAB_ICONS[item.key];
    const isActive =
      item.href !== null &&
      (pathname === item.href || pathname.startsWith(`${item.href}/`));

    const content = (
      <>
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute top-0 left-1/2 h-0.5 w-8 -translate-x-1/2 rounded-full bg-accent transition-all motion-reduce:transition-none"
          />
        )}
        <span className="relative flex items-center justify-center">
          <Icon
            className="size-6"
            strokeWidth={isActive ? 2 : 1.75}
          />
          {item.badgeCount && item.badgeCount > 0 && (
            <span className="absolute -top-1 -right-2 flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-on-accent">
              {item.badgeCount > 99 ? '99+' : item.badgeCount}
            </span>
          )}
        </span>
        <span className={`text-xs leading-none ${isActive ? 'font-semibold' : 'font-normal'}`}>
          {item.label}
        </span>
      </>
    );

    const baseClass = `relative flex min-h-12 min-w-12 flex-1 flex-col items-center justify-center gap-1 px-1 transition-colors ${
      isActive ? 'text-accent' : 'text-ink-muted hover:text-ink'
    }`;

    if (item.key === 'more' || !item.href) {
      return (
        <button
          key={item.key}
          type="button"
          onClick={() => setMoreOpen(true)}
          className={baseClass}
        >
          {content}
        </button>
      );
    }

    return (
      <Link
        key={item.key}
        href={item.href}
        aria-current={isActive ? 'page' : undefined}
        className={baseClass}
      >
        {content}
      </Link>
    );
  };

  return (
    <>
      <nav
        aria-label="Menu utama"
        className={`fixed inset-x-0 bottom-0 ${Z_LAYERS.header} border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden`}
      >
        <div className="mx-auto flex h-16 max-w-lg items-center justify-around px-2">
          <div className="flex flex-1 items-center justify-around">
            {nav.left.map(renderItem)}
          </div>

          {nav.fab && (
            <Link
              href={nav.fab.href}
              className="-mt-4 mx-2 inline-flex h-14 min-w-28 shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-on-accent shadow-lg ring-4 ring-bg transition-transform active:scale-[0.97] motion-reduce:transition-none"
            >
              <Store className="size-5" />
              <span>{nav.fab.label}</span>
            </Link>
          )}

          <div className="flex flex-1 items-center justify-around">
            {nav.right.map(renderItem)}
          </div>
        </div>
      </nav>

      {/* Lainnya Bottom Sheet */}
      {moreOpen && (
        <div
          className={`fixed inset-0 ${Z_LAYERS.dialog} flex items-end bg-black/40 md:hidden`}
          onClick={() => setMoreOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu lainnya"
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-2xl bg-surface pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl"
          >
            <div className="flex h-14 items-center justify-between border-b border-line px-5">
              <h2 className="text-base font-semibold text-ink">Lainnya</h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Tutup menu lainnya"
                className="flex size-11 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle hover:text-ink"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="divide-y divide-line px-3 py-2">
              {nav.moreItems.map((m) => {
                const Icon = TAB_ICONS[m.key];
                return (
                  <Link
                    key={m.key}
                    href={m.href}
                    onClick={() => setMoreOpen(false)}
                    className="flex h-14 items-center justify-between rounded-lg px-2 text-sm font-medium text-ink hover:bg-subtle"
                  >
                    <span className="flex items-center gap-3">
                      <span className="flex size-9 items-center justify-center rounded-full bg-accent-soft text-accent">
                        <Icon className="size-5" />
                      </span>
                      {m.label}
                    </span>
                    <ChevronRight className="size-4 text-ink-muted" />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
