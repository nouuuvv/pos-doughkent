'use client';

import * as React from 'react';
import Link from 'next/link';
import { Order } from '@/types';
import { formatRupiah } from '@/lib/transaction-calculations';

export interface ReceiptPreviewModalProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
  onNewTransaction?: () => void;
}

export function ReceiptPreviewModal({
  order,
  isOpen,
  onClose,
  onNewTransaction,
}: ReceiptPreviewModalProps) {
  // ESC key listener
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !order) return null;

  const handleBrowserPrint = () => {
    window.print();
  };

  const formatDateTime = (isoString?: string) => {
    if (!isoString) return 'Hari ini';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  // Subtotal & line sums
  const calculatedItemsSubtotal = order.items.reduce((sum, item) => sum + item.totalPrice, 0);
  const subtotal = order.subtotal ?? (calculatedItemsSubtotal > 0 ? calculatedItemsSubtotal : order.totalAmount);
  const discountAmount = order.discountAmount ?? 0;
  const taxAmount = order.taxAmount ?? 0;
  const grandTotal = order.totalAmount;

  const isCash =
    order.paymentMethod?.toLowerCase().includes('tunai') ||
    order.paymentMethod?.toLowerCase().includes('cash');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity no-print"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Container */}
      <div className="relative w-full max-w-md bg-surface rounded-2xl border border-outline-variant shadow-2xl overflow-hidden z-10 flex flex-col max-h-[94vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Header (Hidden on Print) */}
        <div className="p-4 border-b border-outline-variant/40 bg-surface-container-low/70 flex items-center justify-between no-print">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-primary">receipt_long</span>
            <h2 className="text-base font-bold text-on-surface">Struk Transaksi</h2>
          </div>
          <button
            onClick={onClose}
            className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container-high transition-colors cursor-pointer"
            aria-label="Tutup struk"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Scrollable Receipt Body (Thermal POS Receipt Layout) */}
        <div
          id="printable-receipt"
          className="flex-1 overflow-y-auto p-6 bg-surface-container-lowest font-mono text-xs text-on-surface space-y-4 select-text"
        >
          {/* Brand Header */}
          <div className="text-center space-y-1 pb-3 border-b border-dashed border-outline-variant">
            <h3 className="font-black text-lg tracking-wider text-primary">PURI DONUTS</h3>
            <p className="text-[11px] text-on-surface-variant font-medium">Artisanal Handcrafted Bakery</p>
            <p className="text-[10px] text-on-surface-variant">Jl. Melawai No. 12, Kebayoran Baru, Jakarta</p>
            <p className="text-[10px] text-on-surface-variant">WA: 0811-2233-4455 • www.puridonuts.id</p>
          </div>

          {/* Receipt Metadata */}
          <div className="space-y-1 text-[11px] pb-3 border-b border-dashed border-outline-variant">
            <div className="flex justify-between">
              <span className="text-on-surface-variant">No. Transaksi:</span>
              <span className="font-bold text-on-surface">{order.orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Tanggal:</span>
              <span>{formatDateTime(order.createdAt)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Pelanggan:</span>
              <span className="font-bold">{order.customerName || 'Pelanggan Umum'}</span>
            </div>
            {order.customerPhone && (
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Telepon:</span>
                <span>{order.customerPhone}</span>
              </div>
            )}
            {order.cashierName && (
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Kasir:</span>
                <span className="font-semibold">{order.cashierName}</span>
              </div>
            )}
            {order.pickupTime && (
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Jadwal:</span>
                <span className="font-semibold text-primary">{order.pickupTime}</span>
              </div>
            )}
          </div>

          {/* Itemized Products */}
          <div className="space-y-2 pb-3 border-b border-dashed border-outline-variant">
            <div className="flex justify-between font-bold text-[11px] text-on-surface-variant uppercase tracking-wider pb-1">
              <span>Produk &amp; Qty</span>
              <span>Subtotal</span>
            </div>
            {order.items.map((item) => (
              <div key={item.id} className="space-y-0.5">
                <div className="flex justify-between font-semibold text-[11px]">
                  <span>{item.productName}</span>
                  <span>{formatRupiah(item.totalPrice)}</span>
                </div>
                <div className="text-[10px] text-on-surface-variant flex justify-between">
                  <span>
                    {item.quantity} pcs @ {formatRupiah(item.unitPrice)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Financial Breakdown */}
          <div className="space-y-1.5 pb-3 border-b border-dashed border-outline-variant text-[11px]">
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Subtotal</span>
              <span>{formatRupiah(subtotal)}</span>
            </div>

            <div className="flex justify-between">
              <span className="text-on-surface-variant">
                Diskon {order.discountType === 'PERCENT' && order.discountValue ? `(${order.discountValue}%)` : ''}
              </span>
              <span className={discountAmount > 0 ? 'text-emerald-700 font-semibold' : ''}>
                {discountAmount > 0 ? `-${formatRupiah(discountAmount)}` : 'Rp 0'}
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-on-surface-variant">
                PPN {order.taxRate ? `(${order.taxRate}%)` : '(0%)'}
              </span>
              <span>{taxAmount > 0 ? formatRupiah(taxAmount) : 'Rp 0'}</span>
            </div>

            <div className="flex justify-between font-bold text-sm text-on-surface pt-2 border-t border-outline-variant/40">
              <span>TOTAL PEMBAYARAN</span>
              <span className="text-primary font-black">{formatRupiah(grandTotal)}</span>
            </div>
          </div>

          {/* Payment Method Details */}
          <div className="space-y-1.5 p-3 rounded-xl bg-surface-container-low border border-outline-variant/50 text-[11px]">
            <div className="flex justify-between items-center">
              <span className="text-on-surface-variant font-semibold">Status:</span>
              <span className="font-bold px-2 py-0.5 rounded text-[10px] uppercase tracking-wider bg-emerald-100 text-emerald-900 border border-emerald-300">
                {order.paymentStatus === 'PAID' ? 'LUNAS' : order.paymentStatus}
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-on-surface-variant">Metode:</span>
              <span className="font-bold text-on-surface">
                {order.paymentMethod || 'Tunai'}
                {order.paymentMethodDescription ? ` (${order.paymentMethodDescription})` : ''}
              </span>
            </div>

            {isCash && order.cashReceived !== undefined && (
              <>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Uang Diterima:</span>
                  <span className="font-semibold">{formatRupiah(order.cashReceived)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Kembalian:</span>
                  <span className="font-bold text-emerald-800">
                    {formatRupiah(order.changeAmount ?? 0)}
                  </span>
                </div>
              </>
            )}

            {order.paidAt && (
              <div className="flex justify-between text-[10px] text-on-surface-variant pt-1 border-t border-outline-variant/20">
                <span>Waktu Pembayaran:</span>
                <span>{formatDateTime(order.paidAt)}</span>
              </div>
            )}
          </div>

          {/* Special Notes if any */}
          {order.notes && (
            <div className="p-2 rounded-lg bg-amber-50/80 border border-amber-200 text-[10px] text-amber-950">
              <span className="font-bold block uppercase tracking-wider mb-0.5">Catatan:</span>
              <span>{order.notes}</span>
            </div>
          )}

          {/* Receipt Footer Message */}
          <div className="text-center text-[10px] text-on-surface-variant pt-2 space-y-0.5">
            <p className="font-bold text-on-surface text-xs">Terima kasih atas pembelian Anda!</p>
            <p>Donat segar dibuat dengan bahan premium.</p>
            <p className="text-[9px] text-outline">Terminal Kasir POS #01 • Puri Donuts</p>
          </div>
        </div>

        {/* Modal Actions (Hidden on Print) */}
        <div className="p-4 border-t border-outline-variant/40 bg-surface-container-low/70 flex flex-wrap items-center justify-between gap-2.5 no-print">
          <div className="flex items-center gap-2">
            {onNewTransaction && (
              <button
                type="button"
                onClick={onNewTransaction}
                className="px-3.5 py-2 text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span>Transaksi Baru</span>
              </button>
            )}
            <Link
              href="/orders"
              onClick={onClose}
              className="px-3 py-2 text-xs font-medium text-on-surface-variant hover:text-on-surface transition-colors flex items-center gap-1"
            >
              <span>Riwayat</span>
              <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-on-surface-variant hover:text-on-surface bg-surface border border-outline-variant rounded-xl hover:bg-surface-container-low transition-colors cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={handleBrowserPrint}
              className="px-4 py-2 text-xs font-bold text-on-primary bg-primary-container hover:bg-surface-tint rounded-xl transition-all flex items-center gap-1.5 shadow-sm active:scale-[0.98] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">print</span>
              <span>Cetak Struk</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
