'use client';

import * as React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ChevronRight } from 'lucide-react';
import type { DashboardTopProduct } from '@/types/dashboard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/empty-state';

export interface DashboardTopProductsProps {
  products: DashboardTopProduct[];
  isLoading: boolean;
}

export function DashboardTopProducts({ products, isLoading }: DashboardTopProductsProps) {
  const topList = React.useMemo(() => products.slice(0, 5), [products]);

  if (isLoading) {
    return (
      <Card className="flex h-full flex-col">
        <CardHeader>
          <Skeleton className="h-5 w-32" />
        </CardHeader>
        <CardContent className="space-y-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Skeleton className="size-10" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-16" />
                </div>
              </div>
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <CardTitle>Produk Terlaris</CardTitle>
        <Link
          href="/products"
          className="inline-flex items-center gap-0.5 text-xs font-medium text-ink-muted hover:text-ink"
        >
          <span>Katalog</span>
          <ChevronRight className="size-4" />
        </Link>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-center">
        {topList.length === 0 ? (
          <EmptyState message="Belum ada produk terjual pada periode ini." />
        ) : (
          <ul className="divide-y divide-line">
            {topList.map((item, idx) => (
              <li
                key={item.productId || `${item.productName}-${idx}`}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-subtle text-xs font-semibold text-ink-muted">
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
                      item.productName.charAt(0).toUpperCase()
                    )}
                  </div>

                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{item.productName}</p>
                    <p className="text-xs text-ink-muted tabular-nums">
                      {item.totalQty} terjual
                    </p>
                  </div>
                </div>

                <span className="shrink-0 text-sm font-medium text-ink tabular-nums">
                  {item.totalRevenueFormatted}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
