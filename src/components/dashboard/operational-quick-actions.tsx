'use client';

import * as React from 'react';
import Link from 'next/link';

export function OperationalQuickActions() {
  const actions = [
    {
      title: 'Buka Kasir POS',
      description: 'Mulai transaksi baru',
      icon: 'point_of_sale',
      href: '/pos',
      primary: true,
    },
    {
      title: 'Riwayat Transaksi',
      description: 'Daftar semua penjualan',
      icon: 'receipt_long',
      href: '/orders',
      primary: false,
    },
    {
      title: 'Laporan Penjualan',
      description: 'Pendapatan & arus kas',
      icon: 'analytics',
      href: '/reports',
      primary: false,
    },
    {
      title: 'Katalog Produk',
      description: 'Stok & harga donat',
      icon: 'bakery_dining',
      href: '/products',
      primary: false,
    },
  ];

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-4 shadow-2xs">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[16px] text-primary">bolt</span>
          Pintasan Cepat Operasional
        </h3>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {actions.map((act) => (
          <Link
            key={act.href}
            href={act.href}
            className={`p-3 rounded-xl border transition-all duration-150 flex flex-col items-start gap-2 active:scale-98 cursor-pointer ${
              act.primary
                ? 'bg-primary-container text-on-primary border-primary hover:bg-surface-tint shadow-xs'
                : 'bg-surface-container-low text-on-surface border-outline-variant/40 hover:bg-surface-container-high hover:border-outline-variant'
            }`}
          >
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                act.primary ? 'bg-surface-tint text-on-primary' : 'bg-surface text-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">{act.icon}</span>
            </div>
            <div>
              <p
                className={`text-xs font-bold leading-tight ${
                  act.primary ? 'text-on-primary' : 'text-on-surface'
                }`}
              >
                {act.title}
              </p>
              <p
                className={`text-[11px] mt-0.5 ${
                  act.primary ? 'text-on-primary/80' : 'text-on-surface-variant'
                }`}
              >
                {act.description}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
