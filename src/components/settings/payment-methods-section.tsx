'use client';

import * as React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

const SUPPORTED_PAYMENT_METHODS = [
  {
    code: 'TUNAI',
    name: 'Tunai (Cash)',
    description: 'Pembayaran uang tunai langsung di kasir dengan perhitungan kembalian otomatis.',
    status: 'Aktif',
  },
  {
    code: 'QRIS',
    name: 'QRIS',
    description: 'Pembayaran non-tunai melalui pemindaian kode QRIS statis/dinamis toko.',
    status: 'Aktif',
  },
  {
    code: 'TRANSFER',
    name: 'Transfer Bank',
    description: 'Pembayaran melalui transfer rekening bank resmi Puri Donuts.',
    status: 'Aktif',
  },
  {
    code: 'LAINNYA',
    name: 'Lainnya',
    description: 'Metode pembayaran alternatif yang dicatat secara manual oleh kasir.',
    status: 'Aktif',
  },
  {
    code: 'SPLIT',
    name: 'Split Payment',
    description: 'Kombinasi lebih dari satu metode pembayaran dalam satu transaksi pesanan.',
    status: 'Didukung Sistem',
  },
];

export function PaymentMethodsSection() {
  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <CardTitle>Metode Pembayaran</CardTitle>
            <Badge>
              Hanya Lihat • Terikat Kontrak POS
            </Badge>
          </div>
          <p className="text-xs text-ink-muted">
            Daftar metode pembayaran resmi yang didukung oleh sistem checkout POS dan sinkronisasi Revenue API.
          </p>
        </div>
      </CardHeader>

      <CardContent className="p-4 md:p-6 space-y-4">
        <div className="divide-y divide-line/30 border border-line/60 rounded-lg">
          {SUPPORTED_PAYMENT_METHODS.map((method) => (
            <div
              key={method.code}
              className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-ink">{method.name}</span>
                  <span className="text-xs font-mono text-ink-muted bg-subtle px-1.5 py-0.5 rounded">
                    {method.code}
                  </span>
                </div>
                <p className="text-xs text-ink-muted">{method.description}</p>
              </div>
              <Badge className="self-start sm:self-center shrink-0">
                {method.status}
              </Badge>
            </div>
          ))}
        </div>

        <p className="text-xs text-ink-muted">
          Catatan: Pengaktifan atau penonaktifan metode pembayaran per outlet belum diaktifkan pada skema saat ini untuk menjaga konsistensi transaksi historis dan kontrak Revenue API POS → Finance.
        </p>
      </CardContent>
    </Card>
  );
}
