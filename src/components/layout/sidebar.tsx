'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUser } from '@/context/user-context';

export const navItems = [
  { label: 'Beranda', href: '/dashboard', icon: 'dashboard' },
  { label: 'POS', href: '/pos', icon: 'point_of_sale' },
  { label: 'Transaksi', href: '/orders', icon: 'receipt_long' },
  { label: 'Pelanggan', href: '/customers', icon: 'group' },
  { label: 'Produk', href: '/products', icon: 'bakery_dining' },
  { label: 'Arus Kas', href: '/cashflow', icon: 'payments' },
  { label: 'Laporan', href: '/reports', icon: 'analytics' },
  { label: 'Pengaturan', href: '/settings', icon: 'settings' },
];

export interface SidebarProps {
  className?: string;
  onNavigate?: () => void;
}

export function Sidebar({ className = '', onNavigate }: SidebarProps) {
  const pathname = usePathname();
  const { currentUser, role, logout } = useUser();

  return (
    <aside
      className={`flex flex-col w-[260px] h-full shrink-0 border-r border-outline-variant bg-surface-container-low select-none ${className}`}
    >
      {/* Brand Header */}
      <div className="px-6 py-5">
        <h2 className="text-2xl font-black tracking-tight text-primary">Puri Donuts</h2>
        <p className="text-xs text-on-surface-variant font-medium mt-0.5">Operasional Toko &amp; Kasir</p>
      </div>

      {/* Quick Action Button */}
      <div className="px-4 mb-4">
        <Link
          href="/pos"
          onClick={onNavigate}
          className="w-full flex items-center justify-center gap-2 bg-primary-container text-on-primary py-2.5 px-4 rounded-xl text-sm font-bold hover:bg-surface-tint transition-all shadow-sm active:scale-[0.98] cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          <span>Transaksi Baru</span>
        </Link>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 flex flex-col gap-1 px-3 overflow-y-auto">
        {navItems.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== '/dashboard' && pathname?.startsWith(item.href)) ||
            (item.href === '/dashboard' && (pathname === '/' || pathname === '/dashboard'));

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors duration-150 active:scale-[0.98] ${
                isActive
                  ? 'text-primary font-bold border-l-2 border-primary bg-surface-container-high rounded-r-lg shadow-2xs'
                  : 'text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface rounded-lg font-medium'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[20px] ${
                  isActive ? 'icon-fill text-primary' : 'text-on-surface-variant'
                }`}
                data-weight={isActive ? 'fill' : undefined}
              >
                {item.icon}
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* User / Manager Profile Footer */}
      <div className="p-4 border-t border-outline-variant/30 mt-auto bg-surface-container-low">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-surface-variant flex items-center justify-center text-primary font-semibold text-xs border border-outline-variant/40 overflow-hidden shrink-0">
            {currentUser?.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.displayName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="material-symbols-outlined text-[20px]">account_circle</span>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-on-surface truncate">
              {currentUser?.displayName || 'Kasir Puri Donuts'}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="inline-block px-1.5 py-0.2 bg-primary/10 text-primary font-semibold text-[10px] rounded">
                {role === 'owner' ? 'Owner' : role === 'manager' ? 'Manajer' : 'Kasir'}
              </span>
              <p className="text-[10px] text-on-surface-variant truncate">
                {currentUser?.user.email || 'kasir@puridonuts.id'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            className="p-1.5 text-on-surface-variant hover:text-error hover:bg-error-container/20 rounded-lg transition-colors cursor-pointer shrink-0"
            title="Keluar (Logout)"
            aria-label="Logout"
          >
            <span className="material-symbols-outlined text-[19px]">logout</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
