'use client';

import * as React from 'react';
import {
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Phone,
  Printer,
  XCircle,
} from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import { useStoreSettings } from '@/context/store-settings-context';
import {
  FULFILLMENT_STATUS_LABELS,
  getPrimaryAction,
} from '@/lib/preorders/status';
import {
  buildWaLink,
  DEFAULT_PREORDER_TEMPLATES,
  renderTemplate,
} from '@/lib/whatsapp/template';
import { formatReceiptDateTime } from '@/lib/receipt/receipt-text';
import { cancelPreorderRpc } from '@/lib/services/preorder-service';
import { notify } from '@/lib/notify';
import type { FulfillmentStatus, Order } from '@/types';

interface PreorderDetailSheetProps {
  order: Order | null;
  canManage: boolean;
  onClose: () => void;
  onTransition: (order: Order, nextStatus: FulfillmentStatus, allowUnpaid?: boolean) => void;
  onOpenSettle: (order: Order) => void;
  onPrintNota: (order: Order) => void;
  onCancelled: (orderId: string) => void;
}

export function PreorderDetailSheet({
  order,
  canManage,
  onClose,
  onTransition,
  onOpenSettle,
  onPrintNota,
  onCancelled,
}: PreorderDetailSheetProps) {
  const settings = useStoreSettings();
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState('');
  const [cancelling, setCancelling] = React.useState(false);
  const [unpaidConfirmOpen, setUnpaidConfirmOpen] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);

  if (!order) return null;

  const status = order.fulfillmentStatus ?? 'BARU';
  const primaryAction = getPrimaryAction(status, order.handoverType ?? 'ANTAR', order.paymentStatus);
  const scheduledText = order.scheduledAt
    ? formatReceiptDateTime(order.scheduledAt, settings?.timezone || 'Asia/Jakarta')
    : '-';
  const [datePart, timePart] = scheduledText.split(', ');
  const templates = {
    ...DEFAULT_PREORDER_TEMPLATES,
    ...(settings?.whatsapp_templates?.preorder ?? {}),
  };

  const buildOrderWa = (tplKey: keyof typeof templates) => {
    const text = renderTemplate(
      templates[tplKey],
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
    return buildWaLink(order.customerPhone, text);
  };

  const handleCancel = async () => {
    if (!cancelReason.trim() || cancelling) return;
    setCancelling(true);
    try {
      await cancelPreorderRpc(order.id, cancelReason.trim());
      notify.success(`Pesanan ${order.orderNumber} dibatalkan.`);
      setCancelOpen(false);
      setCancelReason('');
      onCancelled(order.id);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Gagal membatalkan pesanan.');
    } finally {
      setCancelling(false);
    }
  };

  const canCompleteUnpaid =
    canManage &&
    order.paymentStatus === 'UNPAID' &&
    (status === 'SIAP' || status === 'DIKIRIM');

  return (
    <>
      <Dialog open={Boolean(order)} onClose={onClose} title={order.orderNumber} size="md">
        <div className="flex max-h-[75vh] flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
            <div className="flex items-center gap-1.5">
              <Badge tone={order.paymentStatus === 'PAID' ? 'success' : 'warning'}>
                {order.paymentStatus === 'PAID'
                  ? 'Lunas'
                  : order.paymentStatus === 'VOID'
                    ? 'Dibatalkan'
                    : 'Belum dibayar'}
              </Badge>
              <Badge tone="neutral">{FULFILLMENT_STATUS_LABELS[status]}</Badge>
            </div>

            <div className="relative">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Menu lainnya"
                onClick={() => setMenuOpen((v) => !v)}
              >
                <MoreHorizontal className="size-4" />
              </Button>
              {menuOpen && (
                <div className="absolute right-0 top-9 z-30 w-48 rounded-lg border border-line bg-surface p-1 shadow-md">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onPrintNota(order);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-ink hover:bg-subtle"
                  >
                    <Printer className="size-3.5" />
                    Cetak nota
                  </button>
                  {canManage && order.paymentStatus === 'UNPAID' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setCancelOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-danger hover:bg-danger-soft"
                    >
                      <XCircle className="size-3.5" />
                      Batalkan pesanan
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto py-4">
            {/* Hero total */}
            <div className="rounded-xl border border-line bg-subtle p-4 text-center">
              <p className="text-xs text-ink-muted">Total pesanan</p>
              <Money value={order.totalAmount} className="mt-1 text-3xl font-bold text-ink" />
              <p className="mt-1 text-xs text-ink-muted">
                {order.paymentStatus === 'PAID'
                  ? `Dibayar via ${order.paymentMethod || 'Tunai'}`
                  : `Belum dibayar — bayar saat ${order.handoverType === 'ANTAR' ? 'diantar' : 'diambil'}`}
              </p>
            </div>

            {/* Jadwal & Serah terima */}
            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Jadwal & serah terima
              </h3>
              <div className="rounded-lg border border-line bg-surface p-3 text-sm space-y-1">
                <p className="font-medium text-ink">
                  {order.handoverType === 'ANTAR' ? 'Diantar' : 'Diambil'} · {scheduledText}
                </p>
                {order.deliveryAddress && (
                  <p className="text-xs text-ink-muted">{order.deliveryAddress}</p>
                )}
                {order.deliveryNote && (
                  <p className="text-xs text-ink-muted">Catatan: {order.deliveryNote}</p>
                )}
                {order.deliveryMapUrl && (
                  <a
                    href={order.deliveryMapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                  >
                    <MapPin className="size-3.5" />
                    Buka di Google Maps
                  </a>
                )}
              </div>
            </section>

            {/* Pelanggan */}
            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Pelanggan
              </h3>
              <div className="flex items-center justify-between rounded-lg border border-line bg-surface p-3">
                <div>
                  <p className="text-sm font-medium text-ink">{order.customerName}</p>
                  {order.customerPhone && (
                    <p className="text-xs text-ink-muted">{order.customerPhone}</p>
                  )}
                </div>
                {order.customerPhone && (
                  <div className="flex items-center gap-1.5">
                    <a
                      href={`tel:${order.customerPhone}`}
                      aria-label="Telepon pelanggan"
                      className="flex size-8 items-center justify-center rounded-lg border border-line text-ink-muted hover:bg-subtle hover:text-ink"
                    >
                      <Phone className="size-4" />
                    </a>
                    {buildOrderWa('preorder_confirm') && (
                      <a
                        href={buildOrderWa('preorder_confirm')!}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="WhatsApp pelanggan"
                        className="flex size-8 items-center justify-center rounded-lg border border-line text-success hover:bg-subtle"
                      >
                        <MessageCircle className="size-4" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Item */}
            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Item pesanan
              </h3>
              <div className="divide-y divide-line rounded-lg border border-line bg-surface">
                {order.items.map((it) => (
                  <div key={it.id} className="flex items-center justify-between px-3 py-2 text-sm">
                    <div>
                      <p className="font-medium text-ink">{it.productName}</p>
                      <p className="text-xs text-ink-muted">
                        {it.quantity} x <Money value={it.unitPrice} />
                      </p>
                    </div>
                    <Money value={it.totalPrice} className="font-medium text-ink" />
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Footer actions */}
          {canManage && order.paymentStatus !== 'VOID' && (
            <div className="space-y-2 border-t border-line pt-3">
              {primaryAction && (
                <Button
                  type="button"
                  variant="primary"
                  className="w-full"
                  onClick={() => {
                    if (primaryAction.kind === 'settle') {
                      onOpenSettle(order);
                    } else if (primaryAction.nextStatus) {
                      onTransition(order, primaryAction.nextStatus);
                    }
                  }}
                >
                  {primaryAction.label}
                </Button>
              )}
              {canCompleteUnpaid && (
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  onClick={() => setUnpaidConfirmOpen(true)}
                >
                  Selesai tanpa pembayaran
                </Button>
              )}
            </div>
          )}
        </div>
      </Dialog>

      <Dialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Batalkan pesanan?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>
              Kembali
            </Button>
            <Button
              variant="danger"
              isLoading={cancelling}
              disabled={!cancelReason.trim()}
              onClick={() => void handleCancel()}
            >
              Batalkan pesanan
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-ink-muted">
            Pesanan {order.orderNumber} belum dibayar dan akan langsung dibatalkan.
          </p>
          <textarea
            rows={3}
            placeholder="Alasan pembatalan..."
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            className="w-full rounded-lg border border-line bg-surface p-2.5 text-sm text-ink focus:border-accent focus:outline-none"
          />
        </div>
      </Dialog>

      <Dialog
        open={unpaidConfirmOpen}
        onClose={() => setUnpaidConfirmOpen(false)}
        title="Selesaikan tanpa pembayaran?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setUnpaidConfirmOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setUnpaidConfirmOpen(false);
                onTransition(order, 'SELESAI', true);
              }}
            >
              Ya, tandai selesai
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          Pesanan akan ditandai selesai namun tetap berstatus <strong>Belum Dibayar</strong> dan
          muncul sebagai piutang di tab Belum Dibayar.
        </p>
      </Dialog>
    </>
  );
}
