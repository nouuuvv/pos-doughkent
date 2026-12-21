'use client';

import * as React from 'react';
import type { Order } from '@/types';
import type { StoreSettings } from '@/types/settings';
import { formatRupiah } from '@/lib/transaction-calculations';
import { getReceiptLogo } from '@/lib/receipt/bw-logo';

export interface ReceiptProps {
  order: Order;
  store: StoreSettings | null;
  logoSrc?: string | null;
}

function formatReceiptDate(iso?: string): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function Receipt({ order, store, logoSrc }: ReceiptProps) {
  const cfg = store?.receipt_config;
  const paperSize = cfg?.paper_size ?? '80mm';
  const showLogo = cfg?.show_logo ?? false;
  const showAddress = cfg?.show_address ?? true;
  const showPhone = cfg?.show_phone ?? true;
  const showCashier = cfg?.show_cashier_name ?? true;
  const showCustomer = cfg?.show_customer_name ?? true;

  const phone = store?.phone || store?.whatsapp || null;
  const [bwLogoUrl, setBwLogoUrl] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (logoSrc !== undefined) return;
    if (!showLogo || !store?.logo_url) return;
    let active = true;
    void getReceiptLogo(store.logo_url, paperSize).then((url) => {
      if (active && url) setBwLogoUrl(url);
    });
    return () => {
      active = false;
    };
  }, [logoSrc, showLogo, store?.logo_url, paperSize]);

  const effectiveLogoUrl = logoSrc !== undefined ? logoSrc : bwLogoUrl;
  const itemsSubtotal = order.items.reduce((sum, it) => sum + it.totalPrice, 0);
  const subtotal = order.subtotal ?? (itemsSubtotal > 0 ? itemsSubtotal : order.totalAmount);
  const discountAmount = order.discountAmount ?? 0;
  const taxAmount = order.taxAmount ?? 0;
  const isCash =
    order.paymentMethod?.toLowerCase().includes('tunai') ||
    order.paymentMethod?.toLowerCase().includes('cash');
  const isUnpaidPreorder =
    order.fulfillmentType === 'PREORDER' && order.paymentStatus === 'UNPAID';
  const handoverVerb = order.handoverType === 'ANTAR' ? 'diantar' : 'diambil';

  return (
    <div
      style={{ width: paperSize }}
      className="mx-auto bg-white p-3 font-mono text-xs leading-relaxed text-black tabular-nums"
    >
      {order.paymentStatus === 'VOID' && (
        <div className="mb-2 border border-black py-1 text-center text-xs font-bold tracking-widest">
          *** DIBATALKAN ***
        </div>
      )}
      {isUnpaidPreorder && (
        <div className="mb-2 border border-black py-1 text-center text-xs font-bold tracking-widest">
          NOTA PESANAN
        </div>
      )}
      <div className="space-y-0.5 border-b border-dashed border-black/40 pb-2 text-center">
        {showLogo && store?.logo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={bwLogoUrl || store.logo_url}
            alt={store.store_name}
            className="mx-auto mb-1 h-10 w-auto object-contain grayscale contrast-125"
          />
        )}
        {store?.store_name && <p className="text-sm font-bold">{store.store_name}</p>}
        {showAddress && store?.address && <p>{store.address}</p>}
        {showPhone && phone && <p>{phone}</p>}
      </div>

      <div className="space-y-0.5 border-b border-dashed border-black/40 py-2">
        <div className="flex justify-between gap-2">
          <span>No.</span>
          <span className="font-semibold">{order.orderNumber}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Tanggal</span>
          <span>{formatReceiptDate(order.createdAt)}</span>
        </div>
        {isUnpaidPreorder && order.scheduledAt && (
          <>
            <div className="flex justify-between gap-2">
              <span>Jadwal</span>
              <span>{formatReceiptDate(order.scheduledAt)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Serah terima</span>
              <span>{order.handoverType === 'ANTAR' ? 'Diantar' : 'Diambil'}</span>
            </div>
          </>
        )}
        {showCashier && order.cashierName && (
          <div className="flex justify-between gap-2">
            <span>Kasir</span>
            <span>{order.cashierName}</span>
          </div>
        )}
        {showCustomer && order.customerName && (
          <div className="flex justify-between gap-2">
            <span>Pelanggan</span>
            <span>{order.customerName}</span>
          </div>
        )}
      </div>

      <div className="space-y-1.5 border-b border-dashed border-black/40 py-2">
        {order.items.map((item) => (
          <div key={item.id}>
            <p className="font-medium">{item.productName}</p>
            <div className="flex justify-between gap-2">
              <span>
                {item.quantity} x {formatRupiah(item.unitPrice)}
              </span>
              <span>{formatRupiah(item.totalPrice)}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-0.5 border-b border-dashed border-black/40 py-2">
        <div className="flex justify-between gap-2">
          <span>Subtotal</span>
          <span>{formatRupiah(subtotal)}</span>
        </div>
        {discountAmount > 0 && (
          <div className="flex justify-between gap-2">
            <span>Diskon</span>
            <span>-{formatRupiah(discountAmount)}</span>
          </div>
        )}
        {taxAmount > 0 && (
          <div className="flex justify-between gap-2">
            <span>PPN</span>
            <span>+{formatRupiah(taxAmount)}</span>
          </div>
        )}
        <div className="flex justify-between gap-2 pt-1 font-bold">
          <span>TOTAL</span>
          <span>{formatRupiah(order.totalAmount)}</span>
        </div>
      </div>

      <div className="space-y-0.5 border-b border-dashed border-black/40 py-2">
        {isUnpaidPreorder ? (
          <div className="text-center font-semibold">
            Belum dibayar - bayar saat {handoverVerb}
          </div>
        ) : (
          <>
            <div className="flex justify-between gap-2">
              <span>Metode</span>
              <span>
                {order.paymentMethod || 'Tunai'}
                {order.paymentMethodDescription ? ` (${order.paymentMethodDescription})` : ''}
              </span>
            </div>
            {isCash && order.cashReceived !== undefined && (
              <>
                <div className="flex justify-between gap-2">
                  <span>Uang Diterima</span>
                  <span>{formatRupiah(order.cashReceived)}</span>
                </div>
                <div className="flex justify-between gap-2 font-semibold">
                  <span>Kembalian</span>
                  <span>{formatRupiah(order.changeAmount ?? 0)}</span>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {(cfg?.footer_message || cfg?.footer_note) && (
        <div className="space-y-0.5 pt-2 text-center">
          {cfg.footer_message && <p className="font-medium">{cfg.footer_message}</p>}
          {cfg.footer_note && <p>{cfg.footer_note}</p>}
        </div>
      )}
    </div>
  );
}
