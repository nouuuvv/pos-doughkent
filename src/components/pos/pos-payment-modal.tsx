'use client';

import * as React from 'react';
import { AlertCircle, RotateCcw, WifiOff, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Money } from '@/components/ui/money';
import { Segmented } from '@/components/ui/segmented';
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
  onClose: () => void;
  onConfirmPayment: (data: PaymentConfirmationData) => void;
}

const PAYMENT_METHODS: readonly { value: PaymentMethodType; label: string }[] = [
  { value: 'TUNAI', label: 'Tunai' },
  { value: 'QRIS', label: 'QRIS' },
  { value: 'TRANSFER', label: 'Transfer' },
  { value: 'LAINNYA', label: 'Lainnya' },
];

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
  const cashReceivedNumber = React.useMemo(
    () => parseRupiahInput(rawCashReceived),
    [rawCashReceived]
  );
  const cashChange = React.useMemo(
    () => calculateCashChange(cashReceivedNumber, grandTotal),
    [cashReceivedNumber, grandTotal]
  );
  const quickPresets = React.useMemo(() => getQuickCashPresets(grandTotal), [grandTotal]);

  const [resetDeps, setResetDeps] = React.useState({ isOpen, grandTotal });
  if (resetDeps.isOpen !== isOpen || resetDeps.grandTotal !== grandTotal) {
    setResetDeps({ isOpen, grandTotal });
    if (isOpen) {
      setRawCashReceived('');
      setOtherDescription('');
    }
  }

  const canConfirm = React.useMemo(() => {
    if (isSubmitting || grandTotal <= 0) return false;
    if (selectedMethod === 'TUNAI') return cashChange.isSufficient;
    return true;
  }, [selectedMethod, cashChange.isSufficient, grandTotal, isSubmitting]);

  const handleConfirm = () => {
    if (!canConfirm) return;
    const labels: Record<PaymentMethodType, string> = {
      TUNAI: 'Tunai',
      QRIS: 'QRIS',
      TRANSFER: 'Transfer Bank',
      LAINNYA: 'Lainnya',
    };
    onConfirmPayment({
      method: selectedMethod,
      methodLabel: labels[selectedMethod],
      methodDescription:
        selectedMethod === 'LAINNYA'
          ? otherDescription.trim() || 'Pembayaran Lainnya'
          : undefined,
      cashReceived: selectedMethod === 'TUNAI' ? cashReceivedNumber : undefined,
      changeAmount: selectedMethod === 'TUNAI' ? cashChange.change : undefined,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isRetryable && onRetry) onRetry();
    else handleConfirm();
  };

  const cashInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (isOpen && selectedMethod === 'TUNAI') {
      requestAnimationFrame(() => cashInputRef.current?.focus());
    }
  }, [isOpen, selectedMethod]);

  const confirmLabel = isRetryable
    ? 'Coba Lagi Transaksi'
    : selectedMethod === 'TUNAI'
      ? 'Selesaikan Pembayaran'
      : 'Konfirmasi Sudah Dibayar';

  return (
    <Dialog
      open={isOpen}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title="Pembayaran"
      size="md"
      footer={
        <Button
          type="submit"
          form="pos-payment-form"
          variant="primary"
          size="lg"
          isLoading={isSubmitting}
          disabled={!canConfirm || isSubmitting}
          icon={isRetryable ? <RotateCcw className="size-4" /> : undefined}
          className="h-12 w-full touch-manipulation"
        >
          {confirmLabel}
        </Button>
      }
    >
      <form id="pos-payment-form" onSubmit={handleSubmit} className="space-y-5">
        <div className="flex items-baseline justify-between border-b border-line pb-4">
          <div className="min-w-0">
            <p className="text-xs text-ink-muted">Total pembayaran</p>
            <p className="truncate text-sm text-ink-muted">
              {customerDisplayName} &middot; {itemCount} item
            </p>
          </div>
          <Money value={grandTotal} className="text-3xl font-bold text-ink" />
        </div>

        {errorMessage && (
          <div
            role="alert"
            className={`flex items-start gap-2.5 rounded-lg border p-3 text-sm ${
              isRetryable
                ? 'border-warning/30 bg-warning-soft text-warning'
                : 'border-danger/30 bg-danger-soft text-danger'
            }`}
          >
            {isRetryable ? (
              <WifiOff className="mt-0.5 size-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
            )}
            <div className="space-y-1">
              <p className="font-medium">
                {isRetryable ? 'Koneksi terputus' : 'Gagal memproses pembayaran'}
              </p>
              <p className="text-xs">{errorMessage}</p>
            </div>
          </div>
        )}

        <Segmented
          options={PAYMENT_METHODS}
          value={selectedMethod}
          onChange={setSelectedMethod}
          aria-label="Metode pembayaran"
          className="h-12 w-full [&>button]:flex-1"
        />

        {selectedMethod === 'TUNAI' && (
          <div className="space-y-4">
            {quickPresets.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {quickPresets.slice(0, 4).map((preset) => {
                  const isExact = preset === grandTotal;
                  const isCurrent = cashReceivedNumber === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRawCashReceived(preset.toLocaleString('id-ID'))}
                      className={`h-11 rounded-lg border px-3 text-sm font-medium tabular-nums transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 motion-reduce:transition-none ${
                        isCurrent
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-line bg-surface text-ink hover:bg-subtle'
                      }`}
                    >
                      {isExact ? `Uang Pas · ${formatRupiah(preset)}` : formatRupiah(preset)}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="relative">
              <Input
                ref={cashInputRef}
                label="Uang diterima (Rp)"
                type="text"
                inputMode="numeric"
                value={rawCashReceived}
                onChange={(e) => {
                  const num = parseRupiahInput(e.target.value);
                  setRawCashReceived(num > 0 ? num.toLocaleString('id-ID') : '');
                }}
                placeholder="0"
                autoFocus
                className="h-12 pr-11 text-base font-semibold tabular-nums"
              />
              {rawCashReceived && (
                <button
                  type="button"
                  onClick={() => setRawCashReceived('')}
                  aria-label="Hapus nominal"
                  className="absolute bottom-0 right-0 flex size-12 items-center justify-center text-ink-muted hover:text-ink touch-manipulation"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>

            <div className="flex items-baseline justify-between rounded-lg border border-line bg-subtle px-4 py-3">
              <span className="text-sm font-medium text-ink-muted">Kembalian</span>
              {cashChange.isSufficient ? (
                <Money value={cashChange.change} className="text-2xl font-bold text-success" />
              ) : cashReceivedNumber > 0 ? (
                <span className="text-base font-semibold text-danger tabular-nums">
                  Kurang {formatRupiah(cashChange.shortfall)}
                </span>
              ) : (
                <Money value={0} className="text-2xl font-bold text-ink-faint" />
              )}
            </div>
          </div>
        )}

        {selectedMethod !== 'TUNAI' && (
          <div className="space-y-3">
            <p className="rounded-lg border border-line bg-subtle p-4 text-sm text-ink-muted">
              Pastikan dana sudah masuk sebelum konfirmasi
            </p>
            {selectedMethod === 'LAINNYA' && (
              <Input
                label="Keterangan metode pembayaran"
                value={otherDescription}
                onChange={(e) => setOtherDescription(e.target.value)}
                placeholder="Voucher, e-wallet, atau lainnya"
                className="h-11"
              />
            )}
          </div>
        )}
      </form>
    </Dialog>
  );
}
