'use client';

import * as React from 'react';
import {
  ChevronDown,
  ChevronRight,
  MapPin,
  MessageCircle,
  Phone,
  Truck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import { useStoreSettings } from '@/context/store-settings-context';
import { FULFILLMENT_STATUS_LABELS } from '@/lib/preorders/status';
import { buildMapsUrl, toJakartaDateKey } from '@/lib/preorders/recap';
import {
  buildWaLink,
  DEFAULT_PREORDER_TEMPLATES,
  renderTemplate,
} from '@/lib/whatsapp/template';
import { formatReceiptDateTime } from '@/lib/receipt/receipt-text';
import { formatRupiah } from '@/lib/transaction-calculations';
import type { FulfillmentStatus, Order } from '@/types';

function todayJakarta(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

function formatTime(iso?: string | null): string {
  if (!iso) return '--:--';
  return new Date(iso).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  });
}

interface DeliveriesTabProps {
  orders: Order[];
  canManage: boolean;
  onTransition: (order: Order, nextStatus: FulfillmentStatus, allowUnpaid?: boolean) => void;
  onOpenSettle: (order: Order) => void;
  onOpenDetail: (order: Order) => void;
}

export function DeliveriesTab({
  orders,
  canManage,
  onTransition,
  onOpenSettle,
  onOpenDetail,
}: DeliveriesTabProps) {
  const settings = useStoreSettings();
  const [date, setDate] = React.useState<string>(() => todayJakarta());
  const [showDone, setShowDone] = React.useState(false);

  const dayDeliveries = React.useMemo(
    () =>
      orders
        .filter(
          (o) =>
            o.fulfillmentType === 'PREORDER' &&
            o.handoverType === 'ANTAR' &&
            o.paymentStatus !== 'VOID' &&
            toJakartaDateKey(o.scheduledAt) === date
        )
        .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? '')),
    [orders, date]
  );

  const activeDeliveries = dayDeliveries.filter((o) => o.fulfillmentStatus !== 'SELESAI');
  const doneDeliveries = dayDeliveries.filter((o) => o.fulfillmentStatus === 'SELESAI');

  const totalTagihan = dayDeliveries
    .filter((o) => o.paymentStatus === 'UNPAID')
    .reduce((s, o) => s + o.totalAmount, 0);
  const totalTerkumpul = dayDeliveries
    .filter((o) => o.paymentStatus === 'PAID')
    .reduce((s, o) => s + o.totalAmount, 0);

  const deliveringTpl =
    settings?.whatsapp_templates?.preorder?.preorder_delivering ??
    DEFAULT_PREORDER_TEMPLATES.preorder_delivering;

  const buildDeliveringWa = (order: Order) => {
    const scheduled = order.scheduledAt
      ? formatReceiptDateTime(order.scheduledAt, settings?.timezone || 'Asia/Jakarta')
      : '-';
    const [datePart, timePart] = scheduled.split(', ');
    const text = renderTemplate(
      deliveringTpl,
      {
        nama: order.customerName,
        toko: settings?.store_name || 'Puri Donuts',
        nomor: order.orderNumber,
        tanggal: datePart || scheduled,
        jam: timePart || '',
        ringkasan_item: order.itemsSummary,
        total: order.totalAmountFormatted,
        alamat: order.deliveryAddress || '-',
        metode_serah: 'Diantar',
      },
      'preorder'
    );
    return buildWaLink(order.customerPhone, text);
  };

  return (
    <div className="space-y-4">
      {/* Date & summary strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3.5">
        <p className="text-sm font-medium text-ink">
          <strong>{dayDeliveries.length} antaran</strong> · Tagihan{' '}
          <strong className="tabular-nums">{formatRupiah(totalTagihan)}</strong> · Terkumpul{' '}
          <strong className="tabular-nums text-success">{formatRupiah(totalTerkumpul)}</strong>
        </p>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="h-10 rounded-lg border border-line bg-surface px-3 text-xs text-ink focus:border-accent focus:outline-none"
        />
      </div>

      {activeDeliveries.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-surface py-12 text-center">
          <Truck className="size-8 text-ink-muted" />
          <p className="mt-2 text-sm font-medium text-ink">Tidak ada antaran aktif</p>
          <p className="mt-0.5 text-xs text-ink-muted">Semua antaran untuk tanggal ini sudah selesai.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {activeDeliveries.map((order) => {
            const status = order.fulfillmentStatus ?? 'BARU';
            const mapsUrl = buildMapsUrl(order.deliveryMapUrl, order.deliveryAddress);
            const waUrl = buildDeliveringWa(order);

            return (
              <div
                key={order.id}
                className="space-y-3 rounded-xl border border-line bg-surface p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-ink">
                        {formatTime(order.scheduledAt)}
                      </span>
                      <Badge tone="neutral">{FULFILLMENT_STATUS_LABELS[status]}</Badge>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenDetail(order)}
                      className="mt-1 text-left text-base font-semibold text-ink hover:underline"
                    >
                      {order.customerName}
                    </button>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-ink-muted">
                      {order.paymentStatus === 'PAID' ? 'Lunas' : 'Tagihan'}
                    </p>
                    <Money value={order.totalAmount} className="text-3xl font-bold text-ink" />
                  </div>
                </div>

                {order.deliveryAddress && (
                  <p className="text-sm text-ink">{order.deliveryAddress}</p>
                )}
                {order.deliveryNote && (
                  <p className="text-xs text-ink-muted">Catatan: {order.deliveryNote}</p>
                )}
                <p className="text-xs text-ink-muted">{order.itemsSummary}</p>

                {/* Quick contact & maps buttons (>= 48px touch targets) */}
                <div className="grid grid-cols-3 gap-2">
                  {mapsUrl ? (
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-12 items-center justify-center gap-1.5 rounded-lg border border-line bg-subtle text-xs font-medium text-ink hover:bg-surface"
                    >
                      <MapPin className="size-4 text-accent" />
                      Maps
                    </a>
                  ) : (
                    <div className="flex h-12 items-center justify-center rounded-lg border border-line bg-subtle text-xs text-ink-muted opacity-50">
                      Maps
                    </div>
                  )}

                  {waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-12 items-center justify-center gap-1.5 rounded-lg border border-line bg-subtle text-xs font-medium text-ink hover:bg-surface"
                    >
                      <MessageCircle className="size-4 text-success" />
                      WhatsApp
                    </a>
                  ) : (
                    <div className="flex h-12 items-center justify-center rounded-lg border border-line bg-subtle text-xs text-ink-muted opacity-50">
                      WhatsApp
                    </div>
                  )}

                  {order.customerPhone ? (
                    <a
                      href={`tel:${order.customerPhone}`}
                      className="flex h-12 items-center justify-center gap-1.5 rounded-lg border border-line bg-subtle text-xs font-medium text-ink hover:bg-surface"
                    >
                      <Phone className="size-4 text-ink" />
                      Telepon
                    </a>
                  ) : (
                    <div className="flex h-12 items-center justify-center rounded-lg border border-line bg-subtle text-xs text-ink-muted opacity-50">
                      Telepon
                    </div>
                  )}
                </div>

                {/* Primary action (>= 48px) */}
                {canManage && (
                  <div className="pt-1">
                    {status !== 'DIKIRIM' ? (
                      <Button
                        type="button"
                        variant="primary"
                        className="h-12 w-full text-sm"
                        onClick={() => onTransition(order, 'DIKIRIM')}
                      >
                        Berangkat
                      </Button>
                    ) : order.paymentStatus === 'UNPAID' ? (
                      <Button
                        type="button"
                        variant="primary"
                        className="h-12 w-full text-sm"
                        onClick={() => onOpenSettle(order)}
                      >
                        Terima pembayaran
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="primary"
                        className="h-12 w-full text-sm"
                        onClick={() => onTransition(order, 'SELESAI')}
                      >
                        Tandai selesai
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Collapsed SELESAI section */}
      {doneDeliveries.length > 0 && (
        <div className="rounded-xl border border-line bg-surface">
          <button
            type="button"
            onClick={() => setShowDone((v) => !v)}
            className="flex h-12 w-full items-center justify-between px-4 text-sm font-medium text-ink-muted"
          >
            <span>Selesai ({doneDeliveries.length})</span>
            {showDone ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
          </button>
          {showDone && (
            <div className="divide-y divide-line border-t border-line">
              {doneDeliveries.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onOpenDetail(o)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-sm hover:bg-subtle"
                >
                  <div>
                    <p className="font-medium text-ink">{o.customerName}</p>
                    <p className="text-xs text-ink-muted">{o.deliveryAddress}</p>
                  </div>
                  <div className="text-right">
                    <Money value={o.totalAmount} className="font-semibold text-ink" />
                    <p className="text-[11px] text-success">
                      {o.paymentStatus === 'PAID' ? 'Lunas' : 'Belum dibayar'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
