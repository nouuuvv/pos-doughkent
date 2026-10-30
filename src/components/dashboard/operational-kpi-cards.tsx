'use client';

import * as React from 'react';
import Link from 'next/link';
import { useOrders } from '@/context/orders-context';

export function OperationalKPICards() {
  const { todayTransactionsCount, todayRevenueFormatted, unpaidTransactionsCount } = useOrders();

  const cards = [
    {
      id: 'today-transactions',
      title: 'Transaksi Hari Ini',
      value: todayTransactionsCount.toString(),
      unit: 'transaksi',
      label: 'Penjualan kasir hari ini',
      icon: 'receipt_long',
      href: '/orders?payment=ALL',
      accentBg: 'bg-primary/10',
      accentBorder: 'border-outline-variant/60 hover:border-primary/50',
      accentText: 'text-primary',
      iconColor: 'text-primary',
      pillBg: 'bg-primary/10 text-primary border-primary/20',
    },
    {
      id: 'today-revenue',
      title: 'Pendapatan Hari Ini',
      value: todayRevenueFormatted,
      unit: '',
      label: 'Hanya transaksi lunas',
      icon: 'payments',
      href: '/orders?payment=PAID',
      accentBg: 'bg-emerald-50',
      accentBorder: 'border-emerald-200/80 hover:border-emerald-400',
      accentText: 'text-emerald-900',
      iconColor: 'text-emerald-700',
      pillBg: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    },
    {
      id: 'unpaid-transactions',
      title: 'Transaksi Belum Dibayar',
      value: unpaidTransactionsCount.toString(),
      unit: 'transaksi',
      label: 'Menunggu pelunasan',
      icon: 'pending_actions',
      href: '/orders?payment=UNPAID',
      accentBg: 'bg-amber-50',
      accentBorder: 'border-amber-200/80 hover:border-amber-400',
      accentText: 'text-amber-900',
      iconColor: 'text-amber-700',
      pillBg: 'bg-amber-100 text-amber-900 border-amber-300',
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
      {cards.map((card) => (
        <Link
          key={card.id}
          href={card.href}
          className={`group bg-surface-container-lowest border rounded-2xl p-5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all duration-150 active:scale-[0.99] cursor-pointer ${card.accentBorder}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs md:text-sm font-semibold text-on-surface">
              {card.title}
            </span>
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${card.accentBg} ${card.iconColor}`}
            >
              <span className="material-symbols-outlined text-[20px]">{card.icon}</span>
            </div>
          </div>

          <div className="mt-4 flex items-baseline justify-between gap-2 flex-wrap">
            <div className="text-2xl md:text-3xl font-extrabold tracking-tight text-on-surface group-hover:text-primary transition-colors">
              {card.value}
              {card.unit && (
                <span className="text-xs md:text-sm font-normal text-on-surface-variant ml-1.5">
                  {card.unit}
                </span>
              )}
            </div>

            <span
              className={`text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full border ${card.pillBg}`}
            >
              {card.label}
            </span>
          </div>

          <div className="mt-3 pt-3 border-t border-outline-variant/20 flex items-center justify-between text-xs font-semibold text-primary group-hover:text-primary-container">
            <span>Lihat riwayat transaksi</span>
            <span className="material-symbols-outlined text-[16px] group-hover:translate-x-0.5 transition-transform">
              arrow_forward
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}
