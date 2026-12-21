'use client';

import * as React from 'react';
import { Copy, MessageCircle, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Receipt } from '@/components/receipt/receipt';
import { normalizeWaPhone } from '@/lib/receipt/receipt-text';
import { notify } from '@/lib/notify';
import type { Order } from '@/types';
import type { StoreSettings } from '@/types/settings';

interface PublicReceiptViewProps {
  order: Order;
  store: StoreSettings;
}

export function PublicReceiptView({ order, store }: PublicReceiptViewProps) {
  const waPhone = normalizeWaPhone(store.whatsapp);
  const waHref = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(
        `Halo ${store.store_name}, saya ingin bertanya mengenai transaksi ${order.orderNumber}.`
      )}`
    : null;

  const handleCopyNumber = async () => {
    try {
      await navigator.clipboard.writeText(order.orderNumber);
      notify.success('Nomor transaksi disalin.');
    } catch {
      notify.error('Gagal menyalin nomor transaksi.');
    }
  };

  return (
    <main className="min-h-dvh bg-bg px-4 py-6 print:bg-white print:p-0">
      <div className="mx-auto w-full max-w-[420px] space-y-4">
        <div className="flex flex-col items-center gap-2 text-center print:hidden">
          {store.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={store.logo_url}
              alt={store.store_name}
              className="h-10 w-auto object-contain"
            />
          ) : (
            <div className="flex size-10 items-center justify-center rounded-lg bg-accent text-xs font-semibold text-on-accent">
              PD
            </div>
          )}
          <h1 className="text-base font-semibold text-ink">{store.store_name}</h1>
        </div>

        <div className="flex justify-center rounded-lg border border-line bg-white p-4 shadow-sm print:border-0 print:p-0 print:shadow-none">
          <Receipt order={order} store={store} />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 print:hidden">
          <Button
            type="button"
            variant="primary"
            size="sm"
            icon={<Printer className="size-4" />}
            onClick={() => window.print()}
          >
            Simpan PDF
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={<Copy className="size-4" />}
            onClick={() => void handleCopyNumber()}
          >
            Salin nomor transaksi
          </Button>
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-subtle"
            >
              <MessageCircle className="size-4 text-success" />
              Hubungi toko
            </a>
          )}
        </div>
      </div>
    </main>
  );
}
