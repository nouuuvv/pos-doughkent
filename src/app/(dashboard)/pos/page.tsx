import * as React from 'react';
import { POSView } from '@/components/pos/pos-view';

export const metadata = {
  title: 'Kasir POS | Puri Donuts Operasional',
  description: 'Pencatatan transaksi kasir cepat, pesanan donat artisan, dan pembayaran counter.',
};

export default function POSPage() {
  return <POSView />;
}
