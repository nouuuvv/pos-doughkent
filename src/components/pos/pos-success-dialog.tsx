'use client';

import * as React from 'react';
import { Check, MessageCircle, Printer } from 'lucide-react';
import type { Order } from '@/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Money } from '@/components/ui/money';
import { formatRupiah } from '@/lib/transaction-calculations';

export interface POSSuccessDialogProps {
  order: Order | null;
  isOpen: boolean;
  onNewTransaction: () => void;
  onPrintReceipt: () => void;
}

function normalizeWhatsAppPhone(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^0-9]/g, '');
  if (!digits) return null;
  return digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
}

function buildWhatsAppUrl(order: Order, phone: string): string {
  const lines = [
    `Struk Puri Donuts`,
    `No: ${order.orderNumber}`,
    `Total: ${formatRupiah(order.totalAmount)}`,
    `Metode: ${order.paymentMethod || 'Tunai'}`,
    `Terima kasih!`,
  ];
  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function POSSuccessDialog({
  order,
  isOpen,
  onNewTransaction,
  onPrintReceipt,
}: POSSuccessDialogProps) {
  const newTxBtnRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => newTxBtnRef.current?.focus());
    }
  }, [isOpen]);

  if (!order) return null;

  const isCash =
    order.paymentMethod?.toLowerCase().includes('tunai') ||
    order.paymentMethod?.toLowerCase().includes('cash');
  const itemCount = order.items.reduce((sum, it) => sum + it.quantity, 0);
  const waPhone = normalizeWhatsAppPhone(order.customerPhone);

  return (
    <Dialog
      open={isOpen}
      onClose={onNewTransaction}
      title="Pembayaran berhasil"
      size="sm"
      footer={
        <div className="flex w-full flex-col gap-2">
          <Button
            ref={newTxBtnRef}
            variant="primary"
            size="lg"
            onClick={onNewTransaction}
            className="h-12 w-full touch-manipulation"
          >
            Transaksi Baru
          </Button>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="md"
              icon={<Printer className="size-4" />}
              onClick={onPrintReceipt}
              className="h-11 flex-1 touch-manipulation"
            >
              Cetak Struk
            </Button>
            {waPhone && (
              <a
                href={buildWhatsAppUrl(order, waPhone)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-subtle touch-manipulation"
              >
                <MessageCircle className="size-4" />
                <span>Kirim WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-col items-center space-y-1.5 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
            <Check className="size-6" />
          </div>
          <p className="text-sm font-medium text-ink-muted">Pembayaran berhasil</p>
          <Money value={order.totalAmount} className="text-3xl font-bold text-ink" />
          {isCash && order.cashReceived !== undefined && (
            <p className="text-sm font-medium text-success tabular-nums">
              Kembalian {formatRupiah(order.changeAmount ?? 0)}
            </p>
          )}
        </div>

        <dl className="divide-y divide-line rounded-lg border border-line text-sm">
          <div className="flex justify-between px-3 py-2">
            <dt className="text-ink-muted">No. Transaksi</dt>
            <dd className="font-mono text-xs font-medium text-ink">{order.orderNumber}</dd>
          </div>
          <div className="flex justify-between px-3 py-2">
            <dt className="text-ink-muted">Metode</dt>
            <dd className="font-medium text-ink">{order.paymentMethod || 'Tunai'}</dd>
          </div>
          <div className="flex justify-between px-3 py-2">
            <dt className="text-ink-muted">Pelanggan</dt>
            <dd className="font-medium text-ink">{order.customerName || 'Pelanggan Umum'}</dd>
          </div>
          <div className="flex justify-between px-3 py-2">
            <dt className="text-ink-muted">Jumlah Item</dt>
            <dd className="font-medium text-ink tabular-nums">{itemCount} item</dd>
          </div>
        </dl>
      </div>
    </Dialog>
  );
}
