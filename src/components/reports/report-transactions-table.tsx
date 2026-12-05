'use client';

import * as React from 'react';
import { Search } from 'lucide-react';
import type { ReportTransactionItem } from '@/types/reports';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Money } from '@/components/ui/money';

export interface ReportTransactionsTableProps {
  transactions: ReportTransactionItem[];
  isLoading: boolean;
}

export function ReportTransactionsTable({
  transactions,
  isLoading,
}: ReportTransactionsTableProps) {
  const [search, setSearch] = React.useState('');

  const filtered = React.useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return transactions;
    return transactions.filter(
      (tx) =>
        tx.orderNumber.toLowerCase().includes(q) ||
        tx.cashierName.toLowerCase().includes(q) ||
        tx.paymentMethod.toLowerCase().includes(q)
    );
  }, [transactions, search]);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-col items-stretch gap-3 sm:flex-row sm:items-center">
        <CardTitle>Riwayat Transaksi</CardTitle>
        <div className="sm:w-64">
          <Input
            icon={<Search />}
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari transaksi"
            aria-label="Cari transaksi laporan"
          />
        </div>
      </CardHeader>

      {isLoading ? (
        <div className="space-y-2 p-4">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-9 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState message="Tidak ada transaksi pada periode ini." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="border-b border-line bg-subtle text-xs font-medium text-ink-muted">
              <tr>
                <th className="px-4 py-2.5">No. Transaksi</th>
                <th className="px-4 py-2.5">Waktu</th>
                <th className="px-4 py-2.5">Kasir</th>
                <th className="px-4 py-2.5">Metode</th>
                <th className="px-4 py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm text-ink">
              {filtered.map((tx) => (
                <tr key={tx.id}>
                  <td className="px-4 py-2.5 font-mono text-xs font-medium whitespace-nowrap">
                    {tx.orderNumber}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-ink-muted whitespace-nowrap">
                    {tx.createdAtFormatted}
                  </td>
                  <td className="px-4 py-2.5 font-medium">{tx.cashierName}</td>
                  <td className="px-4 py-2.5 text-xs text-ink-muted whitespace-nowrap">
                    {tx.paymentMethod}
                  </td>
                  <td className="px-4 py-2.5 text-right font-medium whitespace-nowrap">
                    <Money value={tx.totalAmount} />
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
