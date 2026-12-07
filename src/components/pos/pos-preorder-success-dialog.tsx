'use client';

import * as React from 'react';
import { CheckCircle2, MessageCircle, Printer } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import { useStoreSettings } from '@/context/store-settings-context';
import {
  buildWaLink,
  DEFAULT_PREORDER_TEMPLATES,
  renderTemplate,
} from '@/lib/whatsapp/template';
import { formatReceiptDateTime } from '@/lib/receipt/receipt-text';
import type { Order } from '@/types';

interface POSPreorderSuccessDialogProps {
  order: Order | null;
  onNewOrder: () => void;
  onPrintNota: (order: Order) => void;
}

export function POSPreorderSuccessDialog({
  order,
  onNewOrder,
  onPrintNota,
}: POSPreorderSuccessDialogProps) {
  const settings = useStoreSettings();

  if (!order) return null;

  const tplBody =
    settings?.whatsapp_templates?.preorder?.preorder_confirm ??
    DEFAULT_PREORDER_TEMPLATES.preorder_confirm;
  const scheduledText = order.scheduledAt
    ? formatReceiptDateTime(order.scheduledAt, settings?.timezone || 'Asia/Jakarta')
    : '-';
  const [datePart, timePart] = scheduledText.split(', ');

  const waMessage = renderTemplate(
    tplBody,
    {
      nama: order.customerName,
      toko: settings?.store_name || 'Puri Donuts',
      nomor: order.orderNumber,
      tanggal: datePart || scheduledText,
      jam: timePart || '',
      ringkasan_item: order.itemsSummary,
      total: order.totalAmountFormatted,
      alamat: order.deliveryAddress || '-',
      metode_serah: order.handoverType === 'ANTAR' ? 'Diantar' : 'Diambil',
    },
    'preorder'
  );

  const waHref = buildWaLink(order.customerPhone, waMessage);

  return (
    <Dialog
      open={Boolean(order)}
      onClose={onNewOrder}
      title="Pre-order tersimpan"
      size="sm"
      footer={
        <div className="flex w-full flex-col gap-2">
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-subtle"
            >
              <MessageCircle className="size-4 text-success" />
              Kirim konfirmasi WhatsApp
            </a>
          )}
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            icon={<Printer className="size-4" />}
            onClick={() => onPrintNota(order)}
          >
            Cetak nota pesanan
          </Button>
          <Button type="button" variant="primary" className="w-full" onClick={onNewOrder}>
            Pesanan baru
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
          <CheckCircle2 className="size-6" />
        </div>

        <div className="space-y-1">
          <p className="font-mono text-sm font-semibold text-ink">{order.orderNumber}</p>
          <p className="text-xs text-ink-muted">{scheduledText}</p>
        </div>

        <div className="rounded-lg border border-line bg-subtle p-3">
          <p className="text-xs text-ink-muted">Total pesanan</p>
          <Money value={order.totalAmount} className="mt-0.5 text-2xl font-bold text-ink" />
          <div className="mt-2 flex justify-center">
            <Badge tone="warning">Belum dibayar</Badge>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
