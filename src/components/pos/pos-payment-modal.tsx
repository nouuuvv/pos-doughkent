'use client';

import * as React from 'react';
import {
  formatRupiah,
  parseRupiahInput,
  calculateCashChange,
  getQuickCashPresets,
  CalculationResult,
} from '@/lib/transaction-calculations';

export type PaymentMethodType = 'TUNAI' | 'QRIS' | 'TRANSFER' | 'LAINNYA';

export interface PaymentConfirmationData {
  method: PaymentMethodType;
  methodLabel: string;
  methodDescription?: string;
  cashReceived?: number;
  changeAmount?: number;
}

export interface POSPaymentModalProps {
  isOpen: boolean;
  totals: CalculationResult;
  customerDisplayName: string;
  itemCount: number;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  isRetryable?: boolean;
  onRetry?: () => void;
  onClose: () => void; // "Kembali" to order summary
  onConfirmPayment: (data: PaymentConfirmationData) => void;
}

export function POSPaymentModal({
  isOpen,
  totals,
  customerDisplayName,
  itemCount,
  isSubmitting = false,
  errorMessage = null,
  isRetryable = false,
  onRetry,
  onClose,
  onConfirmPayment,
}: POSPaymentModalProps) {
  const [selectedMethod, setSelectedMethod] = React.useState<PaymentMethodType>('TUNAI');
  const [rawCashReceived, setRawCashReceived] = React.useState<string>('');
  const [otherDescription, setOtherDescription] = React.useState<string>('');

  const grandTotal = totals.grandTotal;

  // Real-time cash parsed number
  const cashReceivedNumber = React.useMemo(() => {
    return parseRupiahInput(rawCashReceived);
  }, [rawCashReceived]);

  // Real-time change computation
  const cashChange = React.useMemo(() => {
    return calculateCashChange(cashReceivedNumber, grandTotal);
  }, [cashReceivedNumber, grandTotal]);

  // Sensible quick presets based on grand total
  const quickPresets = React.useMemo(() => {
    return getQuickCashPresets(grandTotal);
  }, [grandTotal]);

  // Initialize or reset cash when modal opens or total changes
  React.useEffect(() => {
    if (isOpen) {
      // Default cash input can be empty or set to total
      setRawCashReceived('');
      setOtherDescription('');
    }
  }, [isOpen, grandTotal]);

  // Close on Escape key
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  // Can confirm payment?
  const canConfirm = React.useMemo(() => {
    if (isSubmitting || grandTotal <= 0) return false;
    if (selectedMethod === 'TUNAI') {
      return cashChange.isSufficient;
    }
    return true;
  }, [selectedMethod, cashChange.isSufficient, grandTotal, isSubmitting]);

  if (!isOpen) return null;

  const handleSelectPreset = (amount: number) => {
    setRawCashReceived(amount.toLocaleString('id-ID'));
  };

  const handleConfirm = () => {
    if (!canConfirm) return;

    let methodLabel = 'Tunai';
    let methodDescription: string | undefined = undefined;

    if (selectedMethod === 'TUNAI') {
      methodLabel = 'Tunai';
    } else if (selectedMethod === 'QRIS') {
      methodLabel = 'QRIS';
    } else if (selectedMethod === 'TRANSFER') {
      methodLabel = 'Transfer Bank';
    } else {
      methodLabel = 'Lainnya';
      methodDescription = otherDescription.trim() || 'Pembayaran Lainnya';
    }

    onConfirmPayment({
      method: selectedMethod,
      methodLabel,
      methodDescription,
      cashReceived: selectedMethod === 'TUNAI' ? cashReceivedNumber : undefined,
      changeAmount: selectedMethod === 'TUNAI' ? cashChange.change : undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
        aria-hidden="true"
      />

      {/* Modal Card */}
      <div className="relative w-full max-w-lg bg-surface rounded-2xl border border-outline-variant shadow-2xl overflow-hidden z-10 flex flex-col max-h-[94vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-outline-variant/40 bg-surface-container-low/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary-container text-on-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">payments</span>
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-on-surface">Pembayaran POS</h2>
              <p className="text-xs text-on-surface-variant">
                {customerDisplayName} • {itemCount} produk
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="text-on-surface-variant hover:text-on-surface p-1.5 rounded-lg hover:bg-surface-container-high transition-colors cursor-pointer disabled:opacity-50"
            aria-label="Kembali"
          >
            <span className="material-symbols-outlined text-[22px]">close</span>
          </button>
        </div>

        {/* Total Highlight Bar */}
        <div className="bg-primary-container/10 border-b border-outline-variant/30 px-5 py-3.5 flex items-center justify-between">
          <span className="text-xs sm:text-sm font-semibold text-on-surface-variant">
            Total Pembayaran
          </span>
          <span className="text-xl sm:text-2xl font-black text-primary tracking-tight">
            {totals.grandTotalFormatted}
          </span>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Server Error / Retry Alert Banner */}
          {errorMessage && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 animate-in fade-in duration-150 ${
                isRetryable
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-950'
                  : 'bg-red-500/10 border-red-500/30 text-red-950'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[20px] shrink-0 mt-0.5 ${
                  isRetryable ? 'text-amber-600' : 'text-red-600'
                }`}
              >
                {isRetryable ? 'wifi_off' : 'error'}
              </span>
              <div className="flex-1 space-y-1">
                <p className="font-bold text-xs sm:text-sm">
                  {isRetryable ? 'Koneksi Terputus / Timeout' : 'Gagal Memproses Checkout'}
                </p>
                <p className="leading-relaxed opacity-90">{errorMessage}</p>
                {isRetryable && (
                  <p className="text-[11px] font-medium text-amber-800 pt-1">
                    Kunci transaksi (idempotency key) tetap tersimpan aman. Kasir dapat mencoba ulang tanpa risiko transaksi ganda.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 1. Payment Method Tabs */}
          <div>
            <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider block mb-2">
              Pilih Metode Pembayaran
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'TUNAI' as const, label: 'Tunai', icon: 'payments' },
                { id: 'QRIS' as const, label: 'QRIS', icon: 'qr_code_scanner' },
                { id: 'TRANSFER' as const, label: 'Transfer Bank', icon: 'account_balance' },
                { id: 'LAINNYA' as const, label: 'Lainnya', icon: 'more_horiz' },
              ].map((m) => {
                const isSelected = selectedMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMethod(m.id)}
                    className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all text-xs font-semibold cursor-pointer active:scale-95 ${
                      isSelected
                        ? 'bg-primary-container text-on-primary border-primary shadow-sm font-bold ring-2 ring-primary/20'
                        : 'bg-surface-container-low text-on-surface-variant border-outline-variant/60 hover:bg-surface-container-high'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[22px]">{m.icon}</span>
                    <span className="text-center">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Method Specific Section */}

          {/* 2.1 CASH / TUNAI */}
          {selectedMethod === 'TUNAI' && (
            <div className="space-y-4 p-4 rounded-xl bg-surface-container-low/70 border border-outline-variant/50 animate-in fade-in duration-150">
              {/* Uang Diterima Input */}
              <div>
                <label className="block text-xs font-bold text-on-surface mb-1.5">
                  Uang Diterima (Rp) <span className="text-error">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-outline">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={rawCashReceived}
                    onChange={(e) => {
                      const num = parseRupiahInput(e.target.value);
                      setRawCashReceived(num > 0 ? num.toLocaleString('id-ID') : '');
                    }}
                    placeholder="0"
                    autoFocus
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl pl-11 pr-4 py-2.5 text-base sm:text-lg font-bold text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                  />
                  {rawCashReceived && (
                    <button
                      type="button"
                      onClick={() => setRawCashReceived('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface p-1"
                    >
                      <span className="material-symbols-outlined text-[18px]">clear</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Quick Preset Buttons */}
              {quickPresets.length > 0 && (
                <div>
                  <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block mb-1.5">
                    Nominal Cepat:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {quickPresets.map((preset) => {
                      const isExact = preset === grandTotal;
                      const isCurrent = cashReceivedNumber === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleSelectPreset(preset)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                            isCurrent
                              ? 'bg-primary-container text-on-primary border-primary'
                              : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:bg-surface-container-high'
                          }`}
                        >
                          {isExact ? `Uang Pas (${formatRupiah(preset)})` : formatRupiah(preset)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Real-time Kembalian Display */}
              <div className="pt-3 border-t border-outline-variant/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-on-surface-variant">
                    Total Pembayaran
                  </span>
                  <span className="text-xs font-semibold text-on-surface">
                    {totals.grandTotalFormatted}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-on-surface-variant">Uang Diterima</span>
                  <span className="text-xs font-semibold text-on-surface">
                    {cashReceivedNumber > 0 ? formatRupiah(cashReceivedNumber) : 'Rp 0'}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-outline-variant/20">
                  <span className="text-sm font-bold text-on-surface">Kembalian</span>
                  <span
                    className={`text-base font-extrabold ${
                      cashChange.isSufficient ? 'text-emerald-700' : 'text-outline'
                    }`}
                  >
                    {cashChange.changeFormatted}
                  </span>
                </div>

                {!cashChange.isSufficient && cashReceivedNumber > 0 && (
                  <p className="text-[11px] font-medium text-error flex items-center gap-1 mt-1">
                    <span className="material-symbols-outlined text-[15px]">warning</span>
                    Uang diterima kurang {formatRupiah(cashChange.shortfall)}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 2.2 QRIS */}
          {selectedMethod === 'QRIS' && (
            <div className="p-4 rounded-xl bg-surface-container-low/70 border border-outline-variant/50 space-y-3 text-center animate-in fade-in duration-150">
              <div className="w-12 h-12 rounded-2xl bg-secondary-container text-on-secondary-container flex items-center justify-center mx-auto">
                <span className="material-symbols-outlined text-2xl">qr_code_scanner</span>
              </div>
              <div>
                <h3 className="font-bold text-sm text-on-surface">Pembayaran via QRIS</h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Tunjukkan barcode standee kasir fisik kepada pelanggan.
                </p>
              </div>
              <div className="p-3 bg-surface-container-lowest rounded-xl border border-outline-variant/40 text-xs text-left space-y-1">
                <p className="font-bold text-on-surface">Instruksi Kasir:</p>
                <p className="text-on-surface-variant">
                  1. Pelanggan memindai QRIS kasir dan membayar tepat{' '}
                  <span className="font-bold text-primary">{totals.grandTotalFormatted}</span>.
                </p>
                <p className="text-on-surface-variant">
                  2. Kasir memverifikasi notifikasi masuk pada aplikasi bank/merchant.
                </p>
                <p className="text-on-surface-variant">
                  3. Klik tombol &ldquo;Konfirmasi Pembayaran&rdquo; setelah dana diterima.
                </p>
              </div>
            </div>
          )}

          {/* 2.3 BANK TRANSFER */}
          {selectedMethod === 'TRANSFER' && (
            <div className="p-4 rounded-xl bg-surface-container-low/70 border border-outline-variant/50 space-y-3 text-center animate-in fade-in duration-150">
              <div className="w-12 h-12 rounded-2xl bg-primary-container/20 text-primary flex items-center justify-center mx-auto">
                <span className="material-symbols-outlined text-2xl">account_balance</span>
              </div>
              <div>
                <h3 className="font-bold text-sm text-on-surface">Pembayaran via Transfer Bank</h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Verifikasi mutasi rekening kasir atau struk transfer nasabah.
                </p>
              </div>
              <div className="p-3 bg-surface-container-lowest rounded-xl border border-outline-variant/40 text-xs text-left space-y-1">
                <p className="font-bold text-on-surface">Instruksi Kasir:</p>
                <p className="text-on-surface-variant">
                  1. Pastikan transfer sejumlah{' '}
                  <span className="font-bold text-primary">{totals.grandTotalFormatted}</span> telah
                  berhasil.
                </p>
                <p className="text-on-surface-variant">
                  2. Cocokkan nama pengirim dengan bukti transfer.
                </p>
                <p className="text-on-surface-variant">
                  3. Klik &ldquo;Konfirmasi Pembayaran&rdquo; untuk menyelesaikan transaksi.
                </p>
              </div>
            </div>
          )}

          {/* 2.4 OTHER / LAINNYA */}
          {selectedMethod === 'LAINNYA' && (
            <div className="p-4 rounded-xl bg-surface-container-low/70 border border-outline-variant/50 space-y-3 animate-in fade-in duration-150">
              <div>
                <label className="block text-xs font-bold text-on-surface mb-1">
                  Keterangan Metode Pembayaran (Opsional)
                </label>
                <input
                  type="text"
                  value={otherDescription}
                  onChange={(e) => setOtherDescription(e.target.value)}
                  placeholder="Contoh: Voucher Diskon, E-wallet GoPay/OVO, Piutang Acara..."
                  className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3.5 py-2 text-xs md:text-sm text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                />
              </div>
              <p className="text-[11px] text-on-surface-variant">
                Metode ini digunakan untuk pembayaran khusus atau non-standar lainnya.
              </p>
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="p-4 sm:p-5 border-t border-outline-variant/40 bg-surface-container-low/80 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2.5 rounded-xl border border-outline-variant bg-surface hover:bg-surface-container-high text-on-surface font-semibold text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            <span>Kembali</span>
          </button>

          <button
            type="button"
            disabled={!canConfirm || isSubmitting}
            onClick={() => {
              if (isRetryable && onRetry) {
                onRetry();
              } else {
                handleConfirm();
              }
            }}
            className={`flex-1 max-w-xs py-2.5 px-4 font-bold text-xs sm:text-sm rounded-xl disabled:opacity-50 disabled:pointer-events-none transition-all shadow-md active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer ${
              isRetryable
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-primary-container text-on-primary hover:bg-surface-tint'
            }`}
          >
            {isSubmitting ? (
              <>
                <span className="material-symbols-outlined text-[18px] animate-spin">refresh</span>
                <span>Memproses...</span>
              </>
            ) : isRetryable ? (
              <>
                <span className="material-symbols-outlined text-[18px]">replay</span>
                <span>Coba Lagi Transaksi</span>
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                <span>Konfirmasi Pembayaran</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
