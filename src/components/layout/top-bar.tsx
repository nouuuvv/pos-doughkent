'use client';

import * as React from 'react';
import { useUser } from '@/context/user-context';

export interface TopBarProps {
  onMenuToggle?: () => void;
}

export function TopBar({ onMenuToggle }: TopBarProps) {
  const { currentUser, role, logout } = useUser();

  return (
    <header className="sticky top-0 right-0 w-full h-16 flex items-center justify-between px-4 md:px-8 z-30 bg-surface border-b border-outline-variant">
      {/* Mobile Menu Trigger & Brand */}
      <div className="flex items-center gap-3 md:hidden">
        <button
          onClick={onMenuToggle}
          className="p-2 -ml-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high rounded-lg active:opacity-80 cursor-pointer"
          aria-label="Buka menu navigasi"
        >
          <span className="material-symbols-outlined text-[22px]">menu</span>
        </button>
        <h2 className="text-lg font-bold text-primary">Puri Donuts</h2>
      </div>

      {/* Universal Search Bar */}
      <div className="hidden sm:flex items-center flex-1 max-w-xs">
        <div className="relative w-64">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">
            search
          </span>
          <input
            type="text"
            placeholder="Cari transaksi, pelanggan..."
            className="w-full pl-9 pr-4 py-1.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-sm text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-shadow"
          />
        </div>
      </div>

      {/* Right-Hand Action Controls */}
      <div className="flex items-center gap-2 ml-auto">
        <button
          className="w-10 h-10 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface transition-colors active:opacity-80 cursor-pointer"
          aria-label="Notifikasi"
          title="Notifikasi"
        >
          <span className="material-symbols-outlined text-[20px]">notifications</span>
        </button>
        <button
          className="w-10 h-10 flex items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface transition-colors active:opacity-80 cursor-pointer"
          aria-label="Bantuan & Panduan"
          title="Bantuan & Panduan"
        >
          <span className="material-symbols-outlined text-[20px]">help</span>
        </button>

        {/* Mobile Profile Trigger with Logout */}
        <button
          type="button"
          onClick={() => logout()}
          className="md:hidden w-8 h-8 rounded-full bg-surface-variant flex items-center justify-center text-primary font-semibold text-xs border border-outline-variant/40 overflow-hidden ml-1 cursor-pointer"
          title={`Masuk sebagai ${currentUser?.displayName || 'Kasir'} (${role}). Klik untuk keluar.`}
          aria-label="Keluar dari akun"
        >
          {currentUser?.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={currentUser.avatarUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <span className="material-symbols-outlined text-[20px]">account_circle</span>
          )}
        </button>
      </div>
    </header>
  );
}
