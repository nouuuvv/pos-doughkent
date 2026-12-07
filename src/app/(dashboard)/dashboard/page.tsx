'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useCan } from '@/context/user-context';
import { useDashboardData } from '@/components/dashboard/use-dashboard-data';
import { DashboardDateFilter } from '@/components/dashboard/dashboard-date-filter';
import { DashboardKPICards } from '@/components/dashboard/dashboard-kpi-cards';
import { SalesTrendChart } from '@/components/dashboard/sales-trend-chart';
import { DashboardTopProducts } from '@/components/dashboard/dashboard-top-products';
import { DashboardErrorState } from '@/components/dashboard/dashboard-error-state';

function formatTodayDate() {
  return new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export default function DashboardPage() {
  const router = useRouter();
  const canViewDashboard = useCan('menu.dashboard');
  const { data, isLoading, error, dateRange, setDateRange, refetch } = useDashboardData();
  const [todayLabel] = React.useState(formatTodayDate);

  React.useEffect(() => {
    if (!canViewDashboard) {
      router.replace('/pos?denied=dashboard');
    }
  }, [canViewDashboard, router]);

  if (!canViewDashboard) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-line pb-4 lg:flex-row lg:items-end">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Beranda</h1>
          <p suppressHydrationWarning className="mt-1 text-sm text-ink-muted">
            {todayLabel}
          </p>
        </div>

        <DashboardDateFilter
          currentRange={dateRange}
          onRangeChange={setDateRange}
          isLoading={isLoading}
        />
      </div>

      {error && (
        <DashboardErrorState error={error} onRetry={refetch} isLoading={isLoading} />
      )}

      <section aria-label="Metrik Utama Penjualan">
        <DashboardKPICards metrics={data?.summary ?? null} isLoading={isLoading} />
      </section>

      <section
        aria-label="Tren dan Produk Terlaris"
        className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-3"
      >
        <div className="lg:col-span-2">
          <SalesTrendChart
            salesTrend={data?.salesTrend ?? []}
            dateRange={dateRange}
            isLoading={isLoading}
          />
        </div>

        <div className="lg:col-span-1">
          <DashboardTopProducts
            products={data?.topProducts ?? []}
            isLoading={isLoading}
          />
        </div>
      </section>
    </div>
  );
}
