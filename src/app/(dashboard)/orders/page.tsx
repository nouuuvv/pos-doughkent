import * as React from 'react';
import { OrdersTable } from '@/components/orders/orders-table';

export const metadata = {
  title: 'Riwayat Transaksi | Puri Donuts Operasional',
  description: 'Kelola dan pantau seluruh transaksi kasir, metode pembayaran, dan cetak struk.',
};

export default function OrdersPage() {
  return <OrdersTable />;
}
