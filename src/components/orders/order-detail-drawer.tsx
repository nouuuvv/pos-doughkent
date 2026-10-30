'use client';

import * as React from 'react';
import { Order } from '@/types';
import { PaymentStatusBadge } from '@/components/ui/badge';
import { RecordPaymentModal } from './record-payment-modal';
import { ReceiptPreviewModal } from './receipt-preview-modal';
import { formatRupiah } from '@/lib/transaction-calculations';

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

export function OrderDetailDrawer({
  order,
  isOpen,
  onClose,
  onRecordPayment,
}: OrderDetailDrawerProps) {
  const [isPaymentModalOpen, setIsPaymentModalOpen] = React.useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = React.useState(false);

  // ESC key listener
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isPaymentModalOpen && !isReceiptModalOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isPaymentModalOpen, isReceiptModalOpen, onClose]);

  if (!isOpen || !order) return null;

  const handleOpenReceipt = () => {
    setIsReceiptModalOpen(true);
  };

  const handleWhatsAppChat = (phone: string, customerName: string, orderNumber: string) => {
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const message = encodeURIComponent(
      `Halo Kak ${customerName}, update mengenai pesanan Puri Donuts ${orderNumber}: `
    );
    window.open(`https://wa.me/${cleanPhone}?text=${message}`, '_blank');
  };

  const formatOrderDate = (isoString?: string) => {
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

  // Financial calculations
  const itemsSubtotal = order.items.reduce((sum, item) => sum + item.totalPrice, 0);
  const subtotal = order.subtotal ?? (itemsSubtotal > 0 ? itemsSubtotal : order.totalAmount);
  const discountAmount = order.discountAmount ?? 0;
  const taxAmount = order.taxAmount ?? 0;
  const grandTotal = order.totalAmount;

  const isCash =
    order.paymentMethod?.toLowerCase().includes('tunai') ||
    order.paymentMethod?.toLowerCase().includes('cash');

  const isUnpaid = order.paymentStatus !== 'PAID';

  return (
    <>
      {/* Backdrop overlay */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 transition-opacity duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Container */}
      <aside
        className="fixed inset-y-0 right-0 w-full sm:w-[480px] bg-surface-container-lowest border-l border-outline-variant shadow-2xl z-50 flex flex-col animate-in slide-in-from-right duration-200"
        aria-label="Detail Transaksi"
      >
        {/* Drawer Header */}
        <div className="p-5 border-b border-outline-variant/30 flex items-start justify-between bg-surface-container-low/60 sticky top-0 z-10">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl font-bold text-on-surface tracking-tight">
                {order.orderNumber}
              </h2>
              <PaymentStatusBadge status={order.paymentStatus} />
            </div>
            <div className="flex items-center gap-3 text-xs text-on-surface-variant mt-1.5 flex-wrap">
              <span className="flex items-center gap-1">
                <span className="material-symbols-outlined text-[15px] text-outline">
                  calendar_today
                </span>
                {formatOrderDate(order.createdAt)}
              </span>
              {order.pickupTime && (
                <>
                  <span>•</span>
                  <span className="flex items-center gap-1 font-medium text-primary">
                    <span className="material-symbols-outlined text-[15px]">schedule</span>
                    {order.pickupTime}
                  </span>
                </>
              )}
              {order.cashierName && (
                <>
                  <span>•</span>
                  <span className="flex items-center gap-1 font-medium text-on-surface">
                    <span className="material-symbols-outlined text-[15px] text-outline">badge</span>
                    Kasir: {order.cashierName}
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
            aria-label="Tutup detail"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Drawer Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* 1. Customer Information Card */}
          <div className="bg-surface rounded-xl p-4 border border-outline-variant/40 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-primary">person</span>
                Informasi Pelanggan
              </h3>
              {order.customerPhone && (
                <button
                  type="button"
                  onClick={() =>
                    handleWhatsAppChat(
                      order.customerPhone || '',
                      order.customerName,
                      order.orderNumber
                    )
                  }
                  className="text-xs font-medium text-primary hover:underline flex items-center gap-1 bg-surface-container-high px-2 py-0.5 rounded-full transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]">chat</span>
                  WhatsApp
                </button>
              )}
            </div>

            <div className="flex items-start gap-3.5 pt-1">
              <div className="w-11 h-11 rounded-full bg-surface-container-high border border-outline-variant/50 flex items-center justify-center text-primary font-bold text-base shrink-0 shadow-2xs">
                {(order.customerName || 'P').charAt(0)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-sm text-on-surface truncate">
                  {order.customerName || 'Pelanggan Umum'}
                </p>
                <p className="text-xs text-on-surface-variant mt-0.5 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px] text-outline">call</span>
                  {order.customerPhone || 'Tidak ada nomor telepon'}
                </p>
                {order.customerEmail && (
                  <p className="text-xs text-on-surface-variant mt-0.5 flex items-center gap-1 truncate">
                    <span className="material-symbols-outlined text-[14px] text-outline">mail</span>
                    {order.customerEmail}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* 2. Order Notes if present */}
          {order.notes && (
            <div className="bg-amber-50/70 rounded-xl p-4 border border-amber-200/80 shadow-2xs space-y-1.5">
              <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-amber-700">
                  sticky_note_2
                </span>
                Catatan Pesanan
              </h3>
              <p className="text-xs sm:text-sm text-amber-950 leading-relaxed font-medium bg-white/60 p-2.5 rounded-lg border border-amber-200/50">
                &ldquo;{order.notes}&rdquo;
              </p>
            </div>
          )}

          {/* 3. Ordered Line Items */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-primary">
                  bakery_dining
                </span>
                Daftar Produk ({order.items.length})
              </h3>
              <span className="text-[11px] text-on-surface-variant">
                {order.items.reduce((total, i) => total + i.quantity, 0)} total donat
              </span>
            </div>

            <div className="bg-surface rounded-xl border border-outline-variant/40 shadow-2xs overflow-hidden">
              <div className="divide-y divide-outline-variant/20 p-3.5 space-y-1">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 first:pt-1 last:pb-1 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="font-bold text-xs text-primary bg-primary/10 px-2 py-0.5 rounded-md mt-0.5 shrink-0">
                        {item.quantity}x
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs md:text-sm font-semibold text-on-surface leading-snug truncate">
                          {item.productName}
                        </p>
                        <p className="text-[11px] text-on-surface-variant mt-0.5">
                          @ {formatRupiah(item.unitPrice)}
                        </p>
                      </div>
                    </div>
                    <span className="font-bold text-xs md:text-sm text-on-surface shrink-0">
                      {formatRupiah(item.totalPrice)}
                    </span>
                  </div>
                ))}

                {/* Financial Summary */}
                <div className="pt-3 space-y-1.5 border-t border-outline-variant/30 mt-2 text-xs">
                  <div className="flex justify-between text-on-surface-variant">
                    <span>Subtotal</span>
                    <span>{formatRupiah(subtotal)}</span>
                  </div>

                  {discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-800">
                      <span>
                        Diskon {order.discountType === 'PERCENT' && order.discountValue ? `(${order.discountValue}%)` : ''}
                      </span>
                      <span className="font-semibold">-{formatRupiah(discountAmount)}</span>
                    </div>
                  )}

                  {taxAmount > 0 && (
                    <div className="flex justify-between text-on-surface-variant">
                      <span>PPN ({order.taxRate}%)</span>
                      <span>+{formatRupiah(taxAmount)}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-sm font-bold text-on-surface pt-2 border-t border-outline-variant/30">
                    <span>Total Pembayaran</span>
                    <span className="text-primary text-base font-black">
                      {formatRupiah(grandTotal)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Payment Information Card */}
          <div className="bg-surface rounded-xl p-4 border border-outline-variant/40 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-primary">payments</span>
                Informasi Pembayaran
              </h3>
              <PaymentStatusBadge status={order.paymentStatus} />
            </div>

            <div className="space-y-2 pt-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">Metode Pembayaran:</span>
                <span className="font-semibold text-on-surface bg-surface-container-high px-2.5 py-0.5 rounded-md">
                  {order.paymentMethod || 'Tunai'}
                  {order.paymentMethodDescription ? ` (${order.paymentMethodDescription})` : ''}
                </span>
              </div>

              {isCash && order.cashReceived !== undefined && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-on-surface-variant">Uang Diterima:</span>
                    <span className="font-semibold">{formatRupiah(order.cashReceived)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-on-surface-variant">Kembalian:</span>
                    <span className="font-bold text-emerald-800">
                      {formatRupiah(order.changeAmount ?? 0)}
                    </span>
                  </div>
                </>
              )}

              {order.paymentStatus === 'PAID' && (
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant">Nominal Lunas:</span>
                  <span className="font-bold text-emerald-700">
                    {order.paymentAmountFormatted || formatRupiah(grandTotal)}
                  </span>
                </div>
              )}

              {order.paidAt && (
                <div className="flex items-center justify-between text-on-surface-variant pt-1 border-t border-outline-variant/20">
                  <span>Waktu Pembayaran:</span>
                  <span className="font-medium">{formatOrderDate(order.paidAt)}</span>
                </div>
              )}

              {order.cashierName && (
                <div className="flex items-center justify-between text-on-surface-variant pt-1 border-t border-outline-variant/20">
                  <span>Kasir / Petugas:</span>
                  <span className="font-semibold text-on-surface">{order.cashierName}</span>
                </div>
              )}
            </div>

            {/* In-Card Record Payment Prompt for Unpaid Order */}
            {isUnpaid && (
              <div className="pt-2 border-t border-outline-variant/30 flex items-center justify-between gap-3 bg-amber-50/50 -mx-4 -mb-4 p-3 rounded-b-xl">
                <div className="flex items-center gap-1.5 text-xs text-amber-900">
                  <span className="material-symbols-outlined text-[16px] text-amber-700">error</span>
                  <span>Pesanan belum diselesaikan pembayarannya</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(true)}
                  className="px-3 py-1.5 text-xs font-bold text-on-primary bg-primary hover:bg-surface-tint rounded-lg transition-colors flex items-center gap-1 shadow-2xs shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">paid</span>
                  Catat Pembayaran
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Drawer Footer Controls */}
        <div className="p-4 border-t border-outline-variant/30 bg-surface-container-low/60 flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-on-surface-variant hover:text-on-surface bg-surface border border-outline-variant rounded-xl hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            Tutup
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleOpenReceipt}
              className="px-4 py-2 text-xs font-bold text-primary bg-primary/10 hover:bg-primary/20 border border-primary/20 rounded-xl transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">receipt_long</span>
              <span>Cetak Struk</span>
            </button>

            {isUnpaid && (
              <button
                type="button"
                onClick={() => setIsPaymentModalOpen(true)}
                className="px-4 py-2 text-xs font-bold text-on-primary bg-primary-container hover:bg-surface-tint rounded-xl transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">check_circle</span>
                <span>Lunaskan</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Record Payment Modal */}
      {onRecordPayment && (
        <RecordPaymentModal
          order={order}
          isOpen={isPaymentModalOpen}
          onClose={() => setIsPaymentModalOpen(false)}
          onRecordPayment={(paymentData) => {
            onRecordPayment(order.id, paymentData);
            setIsPaymentModalOpen(false);
          }}
        />
      )}

      {/* Receipt Preview Modal */}
      <ReceiptPreviewModal
        order={order}
        isOpen={isReceiptModalOpen}
        onClose={() => setIsReceiptModalOpen(false)}
      />
    </>
  );
}
