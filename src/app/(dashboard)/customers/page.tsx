import * as React from 'react';
import { CustomersView } from '@/components/customers/customers-view';

export const metadata = {
  title: 'Pelanggan | Puri Donuts Operasional',
  description: 'Direktori pelanggan setia, level loyalitas, riwayat belanja, dan kontak WhatsApp.',
};

export default function CustomersPage() {
  return <CustomersView />;
}
