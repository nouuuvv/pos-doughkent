import * as React from 'react';
import { SectionHeading } from '@/components/ui/section-heading';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';

export const metadata = {
  title: 'Arus Kas | Puri Donuts Operasional',
  description: 'Pantau arus kas toko, pemasukan penjualan harian, dan pengeluaran operasional.',
};

export default function CashflowPage() {
  return (
    <div className="space-y-6">
      <SectionHeading
        title="Ringkasan Arus Kas"
        description="Pantau arus kas masuk dari kasir POS, pendapatan harian, dan pengeluaran operasional toko."
        action={
          <div className="flex gap-2">
            <Button variant="outline" icon="calendar_today">
              Bulan Ini
            </Button>
            <Button variant="primary" icon="download">
              Ekspor Laporan
            </Button>
          </div>
        }
      />
      <EmptyState
        icon="payments"
        title="Modul Keuangan & Arus Kas"
        description="Pencatatan rincian biaya operasional, laba kotor, dan integrasi mutasi kas akan segera diaktifkan pada fase manajemen keuangan."
      />
    </div>
  );
}
