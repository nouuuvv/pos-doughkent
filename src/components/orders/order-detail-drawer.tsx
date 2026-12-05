'use client';

import * as React from 'react';
import { Printer } from 'lucide-react';
import { Order } from '@/types';
import { PaymentStatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Money } from '@/components/ui/money';
import { formatRupiah } from '@/lib/transaction-calculations';
import { RecordPaymentModal } from './record-payment-modal';
import { ReceiptPreviewModal } from './receipt-preview-modal';

export interface OrderDetailDrawerProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
  onRecordPayment?: (
    orderId: string,
    paymentData: {
      paymentMethod: string;
      paymentAmount: number;
      paymentAmountFormatted: string;
      paidAt: string;
      notes?: string;
    }
  ) => void;
}

function formatDateTime(iso?: string) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function OrderDetailDrawer({
  order,
  isOpen,
  onClose,
  onRecordPayment,
}: OrderDetailDrawerProps) {
  const [receiptOpen, setReceiptOpen] = React.useState(false);
  const [recordOpen, setRecordOpen] = React.useState(false);

  if (!order) return null;

  return (
    <>
      <Dialog
        open={isOpen}
        onClose={onClose}
        title={`Transaksi ${order.orderNumber}`}
        footer={
          <div className="flex w-full gap-2">
            {order.paymentStatus !== 'PAID' && onRecordPayment && (
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setRecordOpen(true)}
              >
                Catat Pembayaran
              </Button>
            )}
            <Button
              variant="primary"
              icon={<Printer className="size-4" />}
              className="flex-1"
              onClick={() => setReceiptOpen(true)}
            >
              Cetak Struk
            </Button>
          </div>
        }
      >
        <div className="space-y-5 text-sm">
          <div className="flex items-center justify-between border-b border-line pb-4">
            <div>
              <p className="font-medium text-ink">{order.customerName || 'Pelanggan Umum'}</p>
              <p className="text-xs text-ink-muted">{formatDateTime(order.createdAt)}</p>
            </div>
            <PaymentStatusBadge status={order.paymentStatus} />
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-ink-muted">Metode</span>
              <span className="font-medium text-ink">{order.paymentMethod || '-'}</span>
            </div>
            {order.pickupTime && (
              <div className="flex justify-between">
                <span className="text-ink-muted">Pengambilan</span>
                <span className="text-ink">{order.pickupTime}</span>
              </div>
            )}
            {order.cashierName && (
              <div className="flex justify-between">
                <span className="text-ink-muted">Kasir</span>
                <span className="text-ink">{order.cashierName}</span>
              </div>
            )}
          </div>

          <ul className="divide-y divide-line border-y border-line">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{item.productName}</p>
                  <p className="text-xs text-ink-muted tabular-nums">
                    {item.quantity} &times; {formatRupiah(item.unitPrice)}
                  </p>
                </div>
                <Money value={item.totalPrice} className="shrink-0 font-medium text-ink" />
              </li>
            ))}
          </ul>

          <div className="space-y-1 text-sm">
            {(order.discountAmount ?? 0) > 0 && (
              <div className="flex justify-between text-success">
                <span>Diskon</span>
                <span className="tabular-nums">-{formatRupiah(order.discountAmount ?? 0)}</span>
              </div>
            )}
            {(order.taxAmount ?? 0) > 0 && (
              <div className="flex justify-between text-ink-muted">
                <span>PPN</span>
                <span className="tabular-nums">+{formatRupiah(order.taxAmount ?? 0)}</span>
              </div>
            )}
            <div className="flex justify-between pt-2 text-base font-semibold text-ink">
              <span>Total</span>
              <Money value={order.totalAmount} />
            </div>
          </div>

          {order.notes && (
            <div className="rounded-lg border border-line bg-subtle p-3 text-xs text-ink-muted">
              <span className="font-medium text-ink">Catatan: </span>
              {order.notes}
            </div>
          )}
        </div>
      </Dialog>

      <ReceiptPreviewModal
        order={order}
        isOpen={receiptOpen}
        onClose={() => setReceiptOpen(false)}
      />

      {onRecordPayment && (
        <RecordPaymentModal
          isOpen={recordOpen}
          orderId={order.id}
          orderNumber={order.orderNumber}
          totalAmount={order.totalAmount}
          onClose={() => setRecordOpen(false)}
          onSuccess={(paymentData) => onRecordPayment(order.id, paymentData)}
        />
      )}
    </>
  );
}
