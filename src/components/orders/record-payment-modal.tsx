'use client';

import * as React from 'react';
import { Order } from '@/types';
import { formatRupiah } from '@/lib/transaction-calculations';

export interface RecordPaymentModalProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
  onRecordPayment: (paymentData: {
    paymentMethod: string;
    paymentAmount: number;
    paymentAmountFormatted: string;
    paidAt: string;
    notes?: string;
  }) => void;
}

export type PaymentMethodOption = 'Tunai' | 'QRIS' | 'Transfer Bank' | 'Lainnya';

const PAYMENT_METHODS: { id: PaymentMethodOption; label: string; icon: string; description: string }[] = [
  { id: 'Tunai', label: 'Tunai', icon: 'payments', description: 'Pelunasan uang tunai di kasir' },
  { id: 'QRIS', label: 'QRIS', icon: 'qr_code_2', description: 'GoPay, OVO, ShopeePay, BCA QRIS' },
  { id: 'Transfer Bank', label: 'Transfer Bank', icon: 'account_balance', description: 'Rekening BCA, Mandiri, BNI' },
  { id: 'Lainnya', label: 'Lainnya', icon: 'credit_card', description: 'EDC kartu debit / e-wallet lain' },
];

interface RecordPaymentFormProps {
  order: Order;
  onClose: () => void;
  onRecordPayment: (paymentData: {
    paymentMethod: string;
    paymentAmount: number;
    paymentAmountFormatted: string;
    paidAt: string;
    notes?: string;
  }) => void;
}

function RecordPaymentForm({ order, onClose, onRecordPayment }: RecordPaymentFormProps) {
  const [selectedMethod, setSelectedMethod] = React.useState<PaymentMethodOption>('Tunai');
  const [amountStr, setAmountStr] = React.useState(order.totalAmount.toString());
  const [referenceNote, setReferenceNote] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  // ESC key listener
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleAmountChange = (val: string) => {
    const rawNumber = val.replace(/[^0-9]/g, '');
    setAmountStr(rawNumber);
    if (error) setError(null);
  };

  const parsedAmount = parseInt(amountStr, 10) || 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!amountStr.trim() || parsedAmount <= 0) {
      setError('Nominal pembayaran harus lebih besar dari Rp 0.');
      return;
    }

    if (parsedAmount > order.totalAmount) {
      setError(
        `Nominal pembayaran tidak boleh melebihi total tagihan (${formatRupiah(order.totalAmount)}).`
      );
      return;
    }

    const formatted = formatRupiah(parsedAmount);
    const timestamp = new Date().toISOString();

    onRecordPayment({
      paymentMethod: selectedMethod,
      paymentAmount: parsedAmount,
      paymentAmountFormatted: formatted,
      paidAt: timestamp,
      notes: referenceNote.trim() || undefined,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Card */}
      <div className="relative w-full max-w-lg bg-surface rounded-2xl border border-outline-variant shadow-2xl overflow-hidden z-10 flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-5 border-b border-outline-variant/40 bg-surface-container-low/70 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-800 flex items-center justify-center shrink-0 shadow-2xs">
              <span className="material-symbols-outlined text-[22px]">paid</span>
            </div>
            <div>
              <h2 className="text-lg font-bold text-on-surface">Catat Pelunasan Pembayaran</h2>
              <p className="text-xs text-on-surface-variant">
                Transaksi <span className="font-semibold text-primary">{order.orderNumber}</span> • {order.customerName || 'Pelanggan Umum'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-on-surface-variant hover:text-on-surface p-1.5 rounded-lg hover:bg-surface-container-high transition-colors cursor-pointer"
            aria-label="Tutup"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Order Summary Pill */}
          <div className="bg-surface-container-low/60 rounded-xl p-3.5 border border-outline-variant/30 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-on-surface-variant uppercase tracking-wider">
                Total Tagihan
              </div>
              <div className="text-xl font-bold text-primary">
                {order.totalAmountFormatted || formatRupiah(order.totalAmount)}
              </div>
            </div>
            <div className="text-right">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300">
                Belum Lunas
              </span>
              <div className="text-[11px] text-on-surface-variant mt-1">
                {order.items.length} jenis donat
              </div>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div>
            <label className="block text-xs font-semibold text-on-surface mb-2">
              Metode Pembayaran
            </label>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_METHODS.map((method) => {
                const isSelected = selectedMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setSelectedMethod(method.id)}
                    className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                      isSelected
                        ? 'border-primary bg-primary/10 shadow-2xs'
                        : 'border-outline-variant bg-surface hover:bg-surface-container-low'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span className="material-symbols-outlined text-primary text-[20px]">
                        {method.icon}
                      </span>
                      {isSelected && (
                        <span className="material-symbols-outlined text-primary text-[18px]">
                          check_circle
                        </span>
                      )}
                    </div>
                    <div>
                      <div className="font-semibold text-xs text-on-surface">{method.label}</div>
                      <div className="text-[10px] text-on-surface-variant leading-tight mt-0.5">
                        {method.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Amount Received Input */}
          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1">
              Nominal Diterima (Rp) <span className="text-error">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-outline">
                Rp
              </span>
              <input
                type="text"
                required
                value={amountStr ? parseInt(amountStr, 10).toLocaleString('id-ID') : ''}
                onChange={(e) => handleAmountChange(e.target.value)}
                placeholder="0"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl pl-9 pr-4 py-2 text-sm text-on-surface font-semibold focus:border-primary focus:ring-1 focus:ring-primary outline-none"
              />
            </div>

            {/* Quick full amount button */}
            <div className="flex gap-1.5 mt-2">
              <button
                type="button"
                onClick={() => setAmountStr(order.totalAmount.toString())}
                className="px-2.5 py-1 text-[11px] font-semibold bg-surface-container border border-outline-variant rounded-lg text-primary hover:bg-surface-container-high transition-colors cursor-pointer"
              >
                Bayar Penuh ({formatRupiah(order.totalAmount)})
              </button>
            </div>

            {error && (
              <p className="text-xs text-error mt-1.5 flex items-center gap-1 font-medium">
                <span className="material-symbols-outlined text-[15px]">error</span>
                {error}
              </p>
            )}
          </div>

          {/* Reference / Notes */}
          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1">
              Catatan Pembayaran (Opsional)
            </label>
            <input
              type="text"
              value={referenceNote}
              onChange={(e) => setReferenceNote(e.target.value)}
              placeholder="Contoh: No. referensi QRIS, bukti transfer BCA..."
              className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none"
            />
          </div>

          {/* Form Actions */}
          <div className="pt-3 border-t border-outline-variant/30 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-on-surface-variant hover:text-on-surface bg-surface border border-outline-variant rounded-xl hover:bg-surface-container-high transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-bold text-on-primary bg-primary-container hover:bg-surface-tint rounded-xl transition-all shadow-sm active:scale-98 flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
              Konfirmasi Pelunasan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function RecordPaymentModal({
  order,
  isOpen,
  onClose,
  onRecordPayment,
}: RecordPaymentModalProps) {
  if (!isOpen || !order) return null;

  return (
    <RecordPaymentForm
      order={order}
      onClose={onClose}
      onRecordPayment={onRecordPayment}
    />
  );
}
