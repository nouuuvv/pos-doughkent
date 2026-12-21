'use client';

import * as React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { DashboardTopProduct } from '@/types/dashboard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/empty-state';

export interface DashboardTopProductsProps {
  products: DashboardTopProduct[];
  isLoading: boolean;
}

export interface TopProductRowMetric extends DashboardTopProduct {
  rank: number;
  barPercent: number;
}

export function computeTopProductMetrics(
  products: readonly DashboardTopProduct[]
): TopProductRowMetric[] {
  const sorted = [...products].sort((a, b) => b.totalQty - a.totalQty).slice(0, 5);
  if (sorted.length === 0) return [];

  const maxQty = Math.max(1, sorted[0].totalQty);

  return sorted.map((item, idx) => ({
    ...item,
    rank: idx + 1,
    barPercent:
      item.totalQty > 0
        ? Math.min(100, Math.max(6, Math.round((item.totalQty / maxQty) * 100)))
        : 0,
  }));
}

export function DashboardTopProducts({ products, isLoading }: DashboardTopProductsProps) {
  const rows = React.useMemo(() => computeTopProductMetrics(products), [products]);

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Produk Terlaris</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-4 w-4" />
                  <Skeleton className="size-10 rounded-lg" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
                <Skeleton className="h-4 w-20" />
              </div>
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Produk Terlaris</CardTitle>
        <Link href="/products" className="text-xs font-medium text-accent hover:underline">
          Lihat katalog
        </Link>
      </CardHeader>

      <CardContent className="flex flex-col justify-start">
        {rows.length === 0 ? (
          <EmptyState message="Belum ada produk terjual pada periode ini." />
        ) : (
          <>
            <div className="divide-y divide-line">
              {rows.map((item, idx) => {
                const initial = item.productName.trim().charAt(0).toUpperCase() || '?';
                return (
                  <div
                    key={item.productId || `${item.productName}-${idx}`}
                    className="py-3 first:pt-0 last:pb-0 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="w-4 shrink-0 text-xs font-medium text-ink-muted tabular-nums">
                          {item.rank}
                        </span>
                        <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-subtle text-xs font-semibold text-ink-muted">
                          {item.imageUrl ? (
                            <Image
                              src={item.imageUrl}
                              alt={item.productName}
                              width={40}
                              height={40}
                              className="size-full object-cover"
                              unoptimized
                            />
                          ) : (
                            <span aria-hidden="true">{initial}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink">
                            {item.productName}
                          </p>
                          <p className="text-xs text-ink-muted tabular-nums">
                            {item.totalQty} terjual
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-ink tabular-nums">
                          {item.totalRevenueFormatted}
                        </p>
                      </div>
                    </div>

                    <div
                      aria-hidden="true"
                      className="h-1.5 w-full overflow-hidden rounded-full bg-subtle"
                    >
                      <div
                        className="h-full origin-left rounded-full bg-accent animate-[motion-bar-grow_400ms_ease-out_forwards] animate-bar-grow"
                        style={{
                          width: `${item.barPercent}%`,
                          animationDelay: `${idx * 40}ms`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {rows.length < 5 && (
              <p className="mt-3 border-t border-line pt-3 text-xs text-ink-muted">
                Menampilkan {rows.length} produk terjual pada periode ini
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
