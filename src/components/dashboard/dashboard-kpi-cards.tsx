'use client';

import * as React from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import type { DashboardSummaryMetrics } from '@/types/dashboard';
import { Skeleton } from '@/components/ui/empty-state';
import { RollingNumber } from '@/components/ui/rolling-number';

export interface DashboardKPICardsProps {
  metrics: DashboardSummaryMetrics | null;
  isLoading: boolean;
}

function GrowthDelta({ growth }: { growth: number | null | undefined }) {
  if (growth === null || growth === undefined || !Number.isFinite(growth)) {
    return null;
  }

  if (growth > 0) {
    return (
      <p className="mt-1 flex items-center gap-1 text-xs font-medium text-success tabular-nums">
        <TrendingUp className="size-3.5 shrink-0" />
        <span>+{growth}% vs periode sebelumnya</span>
      </p>
    );
  }

  if (growth < 0) {
    return (
      <p className="mt-1 flex items-center gap-1 text-xs font-medium text-danger tabular-nums">
        <TrendingDown className="size-3.5 shrink-0" />
        <span>{growth}% vs periode sebelumnya</span>
      </p>
    );
  }

  return (
    <p className="mt-1 text-xs font-medium text-ink-muted tabular-nums">
      0% vs periode sebelumnya
    </p>
  );
}

export function DashboardKPICards({ metrics, isLoading }: DashboardKPICardsProps) {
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
      value: metrics?.totalSalesFormatted ?? 'Rp 0',
      growth: metrics?.salesGrowthPercentage,
    },
    {
      id: 'order-count',
      label: 'Jumlah Transaksi',
      value: (metrics?.orderCount ?? 0).toLocaleString('id-ID'),
      growth: metrics?.orderGrowthPercentage,
    },
    {
      id: 'avg-order-value',
      label: 'Rata-rata Transaksi',
      value: metrics?.avgOrderValueFormatted ?? 'Rp 0',
      growth: null,
    },
    {
      id: 'total-items-sold',
      label: 'Item Terjual',
      value: `${(metrics?.totalItemsSold ?? 0).toLocaleString('id-ID')} pcs`,
      growth: null,
    },
  ];

  return (
    <div className="grid grid-cols-1 divide-y divide-line rounded-lg border border-line bg-surface sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
      {cells.map((cell, idx) => (
        <div
          key={cell.id}
          style={{ '--stagger-index': idx } as React.CSSProperties}
          className="p-4 animate-stagger-in"
        >
          <p className="text-xs font-medium text-ink-muted">{cell.label}</p>
          <p className="mt-2 text-2xl font-semibold text-ink tabular-nums">
            <RollingNumber value={cell.value} />
          </p>
          <GrowthDelta growth={cell.growth} />
        </div>
      ))}
    </div>
  );
}
