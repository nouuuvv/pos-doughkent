'use client';

import * as React from 'react';
import Link from 'next/link';
import { OperationalKPICards } from '@/components/dashboard/operational-kpi-cards';
import { ActiveOrdersSection } from '@/components/dashboard/active-orders-section';
import { OperationalQuickActions } from '@/components/dashboard/operational-quick-actions';

export default function DashboardPage() {
  const [currentDateString, setCurrentDateString] = React.useState('');
  const [greeting, setGreeting] = React.useState('Selamat pagi');

  React.useEffect(() => {
    const now = new Date();
    // Localized date formatting in Indonesian
    const formattedDate = now.toLocaleDateString('id-ID', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    setCurrentDateString(formattedDate);

    // Time-based Indonesian operational greeting
    const hour = now.getHours();
    if (hour >= 4 && hour < 11) {
      setGreeting('Selamat pagi');
    } else if (hour >= 11 && hour < 15) {
      setGreeting('Selamat siang');
    } else if (hour >= 15 && hour < 19) {
      setGreeting('Selamat sore');
    } else {
      setGreeting('Selamat malam');
    }
  }, []);

  return (
    <div className="space-y-6 md:space-y-8">
      {/* Page Header / Operational Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-[30px] font-bold text-on-surface tracking-tight leading-tight">
            {greeting}, Puri.
          </h1>
          <p className="text-sm text-on-surface-variant mt-1 font-medium">
            {currentDateString || 'Dasbor Operasional Kasir'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/orders"
            className="px-3.5 py-2 bg-surface-container-low border border-outline-variant text-on-surface rounded-xl text-xs md:text-sm font-semibold hover:bg-surface-container-high transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">receipt_long</span>
            Riwayat Transaksi
          </Link>
          <Link
            href="/pos"
            className="px-4 py-2 bg-primary-container text-on-primary rounded-xl text-xs md:text-sm font-bold hover:bg-surface-tint transition-all flex items-center gap-2 shadow-sm active:scale-[0.98] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">point_of_sale</span>
            Kasir POS Baru
          </Link>
        </div>
      </div>

      {/* Transaction KPI Cards (Transaksi Hari Ini, Pendapatan Hari Ini, Transaksi Belum Dibayar) */}
      <OperationalKPICards />

      {/* Quick Operational Shortcuts */}
      <OperationalQuickActions />

      {/* Recent Transactions Section */}
      <ActiveOrdersSection />
    </div>
  );
}
