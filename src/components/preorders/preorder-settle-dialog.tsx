'use client';

import * as React from 'react';
import { Banknote, Building2, QrCode, Wallet } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { MoneyInput } from '@/components/ui/money-input';
import { useStoreSettings } from '@/context/store-settings-context';
import { settleOrderRpc } from '@/lib/services/preorder-service';
import { generateIdempotencyKey } from '@/lib/services/checkout-service';
import { formatRupiah } from '@/lib/transaction-calculations';
import { notify } from '@/lib/notify';
import type { Order } from '@/types';

type PaymentMethodKey = 'TUNAI' | 'QRIS' | 'TRANSFER' | 'LAINNYA';

interface PreorderSettleDialogProps {
  order: Order | null;
  onClose: () => void;
  onSettled: (updated: Order) => void;
}

export function PreorderSettleDialog({
  order,
  onClose,
  onSettled,
}: PreorderSettleDialogProps) {
  const settings = useStoreSettings();
  const [method, setMethod] = React.useState<PaymentMethodKey>('TUNAI');
  const [cashReceivedOverride, setCashReceivedOverride] = React.useState<number | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [networkError, setNetworkError] = React.useState<string | null>(null);

  if (!order) return null;

  const cashNum = cashReceivedOverride ?? Math.round(order.totalAmount);

  const paymentCfg = settings?.payment_config?.methods;
  const allMethods: Array<{ key: PaymentMethodKey; label: string; icon: React.ReactNode }> = [
    { key: 'TUNAI', label: 'Tunai', icon: <Banknote className="size-4" /> },
    { key: 'QRIS', label: 'QRIS', icon: <QrCode className="size-4" /> },
    { key: 'TRANSFER', label: 'Transfer', icon: <Building2 className="size-4" /> },
    { key: 'LAINNYA', label: 'Lainnya', icon: <Wallet className="size-4" /> },
  ];
  const methods = allMethods.filter((m) => (paymentCfg ? paymentCfg[m.key]?.enabled !== false : true));

  const change = Math.max(0, cashNum - order.totalAmount);
  const canConfirm = method !== 'TUNAI' || cashNum >= order.totalAmount;

  const getStableIdempotencyKey = (orderId: string): string => {
    const storageKey = `settle-idem-${orderId}`;
    try {
      const existing = window.sessionStorage.getItem(storageKey);
      if (existing) return existing;
      const fresh = generateIdempotencyKey();
      window.sessionStorage.setItem(storageKey, fresh);
      return fresh;
    } catch {
      return generateIdempotencyKey();
    }
  };

  const handleConfirm = async () => {
    if (submitting || !canConfirm) return;
    setSubmitting(true);
    setNetworkError(null);
    try {
      // Idempotency key is persisted per order in sessionStorage so retries after a network
      // drop never double-charge. Full offline queue will be added in the PWA step.
      const idemKey = getStableIdempotencyKey(order.id);
      const settled = await settleOrderRpc({
        orderId: order.id,
        idempotencyKey: idemKey,
        method,
        cashReceived: method === 'TUNAI' ? cashNum : null,
        markDone: true,
      });
      try {
        window.sessionStorage.removeItem(`settle-idem-${order.id}`);
      } catch {
        // ignore
      }
      notify.success(`Pembayaran ${order.orderNumber} berhasil dicatat.`);
      onSettled(settled);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isNetwork =
        !navigator.onLine || /fetch|network|timeout|failed to fetch/i.test(msg);
      if (isNetwork) {
        setNetworkError('Tidak ada koneksi. Pembayaran belum tersimpan.');
      } else {
        notify.error(msg || 'Gagal memproses pembayaran.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={Boolean(order)}
      onClose={onClose}
      title="Terima pembayaran"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button
            variant="primary"
            isLoading={submitting}
            disabled={!canConfirm}
            onClick={() => void handleConfirm()}
          >
            {networkError ? 'Coba lagi' : 'Konfirmasi Lunas'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {networkError && (
          <div className="rounded-lg bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
            {networkError}
          </div>
        )}
        <div className="rounded-lg border border-line bg-subtle p-3 text-center">
          <p className="text-xs text-ink-muted">{order.orderNumber}</p>
          <Money value={order.totalAmount} className="mt-0.5 text-2xl font-bold text-ink" />
        </div>

        <div className="grid grid-cols-2 gap-2">
          {methods.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => setMethod(m.key)}
              className={`flex h-10 items-center justify-center gap-2 rounded-lg border text-sm font-medium transition-colors ${
                method === m.key
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-line bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              {m.icon}
              {m.label}
            </button>
          ))}
        </div>

        {method === 'TUNAI' && (
          <div className="space-y-2">
            <label className="block text-xs font-medium text-ink">Uang diterima</label>
            <MoneyInput
              aria-label="Uang diterima"
              value={cashNum}
              onChange={(val) => setCashReceivedOverride(val)}
            />
            <div className="flex justify-between text-xs text-ink-muted">
              <span>Kembalian</span>
              <span className="font-semibold text-ink">{formatRupiah(change)}</span>
            </div>
          </div>
        )}

        {method === 'QRIS' && paymentCfg?.QRIS?.qris_image_url && (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-line bg-surface p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={paymentCfg.QRIS.qris_image_url}
              alt="QRIS"
              className="max-h-52 w-auto rounded object-contain"
            />
            {paymentCfg.QRIS.merchant_name && (
              <p className="text-xs font-medium text-ink">{paymentCfg.QRIS.merchant_name}</p>
            )}
          </div>
        )}

        {method === 'TRANSFER' && (paymentCfg?.TRANSFER?.accounts?.length ?? 0) > 0 && (
          <div className="space-y-2 rounded-lg border border-line bg-subtle p-3 text-xs">
            {paymentCfg!.TRANSFER.accounts.map((acc, idx) => (
              <div key={idx} className="flex justify-between gap-2">
                <span className="font-semibold text-ink">{acc.bank_name}</span>
                <span className="font-mono text-ink-muted">
                  {acc.account_number} ({acc.account_holder})
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Dialog>
  );
}
