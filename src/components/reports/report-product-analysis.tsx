'use client';

import * as React from 'react';
import type { ProductReportItem } from '@/types/reports';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/empty-state';
import { Money } from '@/components/ui/money';

export interface ReportProductAnalysisProps {
  products: ProductReportItem[];
  bestSellingProduct: ProductReportItem | null;
  lowestSellingProduct: ProductReportItem | null;
  isLoading: boolean;
}

export function ReportProductAnalysis({ products, isLoading }: ReportProductAnalysisProps) {
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Penjualan per Produk</CardTitle>
      </CardHeader>

      {isLoading ? (
        <div className="space-y-2 p-4">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-9 w-full" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <EmptyState message="Belum ada produk terjual pada periode ini." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-line bg-subtle text-xs font-medium text-ink-muted">
              <tr>
                <th className="px-4 py-2.5">Produk</th>
                <th className="px-4 py-2.5 text-right">Terjual</th>
                <th className="px-4 py-2.5 text-right">Pendapatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm text-ink">
              {products.map((row) => (
                <tr key={row.productId || row.productName}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-ink">{row.productName}</p>
                    <p className="text-xs text-ink-muted">{row.category}</p>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-ink-muted">
                    {row.totalQty}
                  </td>
                  <td className="px-4 py-2.5 text-right font-medium">
                    <Money value={row.totalRevenue} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
