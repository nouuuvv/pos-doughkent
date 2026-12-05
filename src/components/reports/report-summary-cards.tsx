'use client';

import * as React from 'react';
import type { DashboardSummaryMetrics } from '@/types/dashboard';
import { Skeleton } from '@/components/ui/empty-state';

export interface ReportSummaryCardsProps {
  summary: DashboardSummaryMetrics | null;
  isLoading: boolean;
}

export function ReportSummaryCards({ summary, isLoading }: ReportSummaryCardsProps) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 divide-y divide-line rounded-lg border border-line bg-surface sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-3 p-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-7 w-32" />
          </div>
        ))}
      </div>
    );
  }

  const cells = [
    {
      id: 'total-sales',
      label: 'Total Penjualan',
      value: summary?.totalSalesFormatted ?? 'Rp 0',
    },
    {
      id: 'order-count',
      label: 'Jumlah Transaksi',
      value: (summary?.orderCount ?? 0).toLocaleString('id-ID'),
    },
    {
      id: 'avg-order-value',
      label: 'Rata-rata Transaksi',
      value: summary?.avgOrderValueFormatted ?? 'Rp 0',
    },
    {
      id: 'total-items',
      label: 'Item Terjual',
      value: `${(summary?.totalItemsSold ?? 0).toLocaleString('id-ID')} pcs`,
    },
  ];

  return (
    <div className="grid grid-cols-1 divide-y divide-line rounded-lg border border-line bg-surface sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
      {cells.map((cell) => (
        <div key={cell.id} className="p-4">
          <p className="text-xs font-medium text-ink-muted">{cell.label}</p>
          <p className="mt-2 text-2xl font-semibold text-ink tabular-nums">{cell.value}</p>
        </div>
      ))}
    </div>
  );
}
