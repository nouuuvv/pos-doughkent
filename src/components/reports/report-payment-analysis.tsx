'use client';

import * as React from 'react';
import type { PaymentMethodSummary } from '@/types/reports';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/empty-state';
import { Money } from '@/components/ui/money';

export interface ReportPaymentAnalysisProps {
  paymentMethods: PaymentMethodSummary[];
  totalSales: number;
  isLoading: boolean;
}

export function ReportPaymentAnalysis({
  paymentMethods,
  isLoading,
}: ReportPaymentAnalysisProps) {
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Metode Pembayaran</CardTitle>
      </CardHeader>

      {isLoading ? (
        <div className="space-y-2 p-4">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-9 w-full" />
          ))}
        </div>
      ) : paymentMethods.length === 0 ? (
        <EmptyState message="Belum ada transaksi pada periode ini." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-line bg-subtle text-xs font-medium text-ink-muted">
              <tr>
                <th className="px-4 py-2.5">Metode</th>
                <th className="px-4 py-2.5 text-right">Transaksi</th>
                <th className="px-4 py-2.5 text-right">Porsi</th>
                <th className="px-4 py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm text-ink">
              {paymentMethods.map((row) => (
                <tr key={row.method}>
                  <td className="px-4 py-2.5 font-medium text-ink">{row.label}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-ink-muted">
                    {row.transactionCount}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-ink-muted">
                    {row.percentage.toFixed(1)}%
                  </td>
                  <td className="px-4 py-2.5 text-right font-medium">
                    <Money value={row.totalAmount} />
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
