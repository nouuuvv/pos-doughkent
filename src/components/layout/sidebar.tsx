'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUser } from '@/context/user-context';
import { useStoreSettings } from '@/context/store-settings-context';
import { can } from '@/lib/auth/permissions';
import { MENU_ITEMS, type MenuKey } from '@/lib/auth/menu';
import {
  BarChart3,
  ClipboardList,
  LayoutDashboard,
  Package,
  ReceiptText,
  Settings,
  Store,
  Users,
} from 'lucide-react';

const MENU_ICONS: Record<MenuKey, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  pos: Store,
  preorders: ClipboardList,
  orders: ReceiptText,
  customers: Users,
  products: Package,
  reports: BarChart3,
  settings: Settings,
};

export interface SidebarProps {
  /** Force full 224px width (used inside the mobile drawer). */
  expanded?: boolean;
  onNavigate?: () => void;
}

export function Sidebar({ expanded = false, onNavigate }: SidebarProps) {
  const pathname = usePathname();
  const { role, permissions } = useUser();
  const store = useStoreSettings();
  const [logoError, setLogoError] = React.useState(false);
  const visibleNavItems = MENU_ITEMS.filter(
    (item) => !item.isPrimaryAction && can(role, item.permission, permissions)
  );
  const widthClass = expanded ? 'w-56' : 'w-16 lg:w-56';
  const labelClass = expanded ? 'inline' : 'hidden lg:inline';

  return (
    <aside
      className={`flex h-full shrink-0 flex-col border-r border-line bg-surface select-none ${widthClass}`}
    >
      <div
        className={`flex h-14 md:h-16 shrink-0 items-center gap-2.5 border-b border-line ${
          expanded ? 'px-4' : 'justify-center px-2 lg:justify-start lg:px-4'
        }`}
      >
        {store?.logo_url && !logoError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={store.logo_url}
            alt="Logo Puri Donuts"
            onError={() => setLogoError(true)}
            className="size-8 shrink-0 rounded-lg object-cover border border-line"
          />
        ) : (
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-xs font-semibold text-on-accent">
            PD
          </div>
        )}
        <span className={`truncate text-base font-semibold text-ink ${labelClass}`}>
          Puri Donuts
        </span>
      </div>

      <div className={`shrink-0 pt-3 ${expanded ? 'px-3' : 'px-2 lg:px-3'}`}>
        <Link
          href="/pos"
          onClick={onNavigate}
          title="Buka Kasir"
          aria-label="Buka Kasir"
          className={`flex h-10 items-center gap-2 rounded-lg bg-accent text-sm font-medium text-on-accent transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 ${
            expanded ? 'justify-center px-3' : 'justify-center px-0 lg:px-3'
          }`}
        >
          <Store className="size-4 shrink-0" />
          <span className={labelClass}>Buka Kasir</span>
        </Link>
      </div>

      <nav
        aria-label="Navigasi utama"
        className={`flex-1 space-y-1 overflow-y-auto py-3 ${expanded ? 'px-3' : 'px-2 lg:px-3'}`}
      >
        {visibleNavItems.map((item) => {
          const Icon = MENU_ICONS[item.key];
          const isActive =
            pathname === item.href ||
            (item.href !== '/dashboard' && pathname?.startsWith(item.href)) ||
            (item.href === '/dashboard' && (pathname === '/' || pathname === '/dashboard'));

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              title={item.label}
              aria-current={isActive ? 'page' : undefined}
              className={`flex h-10 items-center gap-2.5 rounded-lg text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 ${
                expanded ? 'px-3' : 'justify-center px-0 lg:justify-start lg:px-3'
              } ${
                isActive
                  ? 'bg-accent-soft font-medium text-accent'
                  : 'text-ink-muted hover:bg-subtle hover:text-ink'
              }`}
            >
              <Icon className="size-4 shrink-0" />
              <span className={`truncate ${labelClass}`}>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
