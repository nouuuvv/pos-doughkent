'use client';

import * as React from 'react';
import { ChevronRight, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { formatRupiah } from '@/lib/transaction-calculations';
import { RollingNumber } from '@/components/ui/rolling-number';
import { usePosCart } from './pos-cart-context';
import { POSCartItems } from './pos-cart-items';
import { POSCartChips } from './pos-cart-chips';
import type { PreorderDraft } from './pos-preorder-state';

export type PosOrderMode = 'LANGSUNG' | 'PREORDER';

export interface POSCartProps {
  isSubmitting: boolean;
  onProceedToPayment: () => void;
  /** Lets the mobile drawer close itself after clearing. */
  onCleared?: () => void;
  canPreorder?: boolean;
  orderMode?: PosOrderMode;
  onOrderModeChange?: (mode: PosOrderMode) => void;
  preorderDraft?: PreorderDraft;
  onOpenPreorderSheet?: () => void;
}

export function POSCart({
  isSubmitting,
  onProceedToPayment,
  onCleared,
  canPreorder = false,
  orderMode = 'LANGSUNG',
  onOrderModeChange,
  preorderDraft,
  onOpenPreorderSheet,
}: POSCartProps) {
  const { state, customers, totals, itemCount, clear } = usePosCart();
  const { items, discountType } = state;
  const isPreorder = canPreorder && orderMode === 'PREORDER';
  const deliveryFee =
    isPreorder && preorderDraft?.handoverType === 'ANTAR' ? preorderDraft.deliveryFee : 0;
  const displayTotal = totals.grandTotal + deliveryFee;
  const isCartValid = items.length > 0 && displayTotal > 0;
  const showBreakdown = totals.discountAmount > 0 || totals.taxAmount > 0 || deliveryFee > 0;
  const selectedCustomer = customers.find((c) => c.id === state.customer.selectedCustomerId);
  const hasPreorderDetails = Boolean(
    selectedCustomer &&
      preorderDraft?.date &&
      (preorderDraft.handoverType === 'AMBIL' || preorderDraft.deliveryAddress.trim())
  );
  const shortSchedule = preorderDraft?.date
    ? `${new Date(`${preorderDraft.date}T00:00:00Z`).toLocaleDateString('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      })} ${preorderDraft.time.replace(':', '.')}`
    : '';

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-ink">Pesanan</h2>
          <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-ink-muted tabular-nums">
            {itemCount}
          </span>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            onClick={() => {
              clear();
              onCleared?.();
            }}
            aria-label="Kosongkan pesanan"
            className="flex size-11 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/30 motion-reduce:transition-none touch-manipulation"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </div>

      {canPreorder && onOrderModeChange && (
        <div className="shrink-0 border-b border-line px-4 py-2">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-subtle p-1">
            {(['LANGSUNG', 'PREORDER'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onOrderModeChange(m)}
                className={`h-8 rounded-md text-xs font-medium transition-colors ${
                  orderMode === m
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {m === 'LANGSUNG' ? 'Langsung' : 'Pre-order'}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-4">
        <POSCartItems />
      </div>

      <div className="shrink-0 border-t border-line bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
        <POSCartChips preorderMode={isPreorder} />

        {isPreorder && onOpenPreorderSheet && (
          <button
            type="button"
            onClick={onOpenPreorderSheet}
            className={`mb-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
              hasPreorderDetails
                ? 'border-line bg-subtle text-ink hover:border-accent/50'
                : 'border-warning/40 bg-warning-soft text-warning'
            }`}
          >
            {hasPreorderDetails ? (
              <>
                <span className="truncate font-medium">
                  {selectedCustomer?.name} ·{' '}
                  {preorderDraft?.handoverType === 'ANTAR' ? 'Diantar' : 'Diambil'} ·{' '}
                  {shortSchedule}
                </span>
                <span className="shrink-0 text-ink-muted">Ubah</span>
              </>
            ) : (
              <>
                <span className="font-medium">Isi detail pesanan</span>
                <ChevronRight className="size-4 shrink-0" />
              </>
            )}
          </button>
        )}

        {showBreakdown && (
          <div className="mb-2 space-y-1 border-t border-line pt-2 text-sm">
            <div className="flex justify-between text-ink-muted">
              <span>Subtotal</span>
              <Money value={totals.subtotal} />
            </div>
            {totals.discountAmount > 0 && (
              <div className="flex justify-between text-success">
                <span>
                  Diskon {discountType === 'PERCENT' ? `${totals.discountValue}%` : ''}
                </span>
                <span className="tabular-nums">-{totals.discountAmountFormatted}</span>
              </div>
            )}
            {totals.taxAmount > 0 && (
              <div className="flex justify-between text-ink-muted">
                <span>PPN {totals.taxRate}%</span>
                <span className="tabular-nums">+{totals.taxAmountFormatted}</span>
              </div>
            )}
            {deliveryFee > 0 && (
              <div className="flex justify-between text-ink-muted">
                <span>Ongkos kirim</span>
                <Money value={deliveryFee} />
              </div>
            )}
          </div>
        )}

        <div className="mb-3 border-t border-line pt-2">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-medium text-ink-muted">Total</span>
            <RollingNumber
              value={formatRupiah(displayTotal)}
              className="text-3xl font-bold text-ink"
            />
          </div>
          {isPreorder && (
            <p className="mt-0.5 text-right text-xs text-ink-muted">
              {preorderDraft?.handoverType === 'ANTAR'
                ? 'Dibayar saat diantar'
                : 'Dibayar saat diambil'}
            </p>
          )}
        </div>

        <Button
          variant="primary"
          size="lg"
          disabled={!isCartValid || isSubmitting}
          isLoading={isSubmitting}
          onClick={isPreorder ? onOpenPreorderSheet : onProceedToPayment}
          className="h-12 w-full touch-manipulation"
        >
          {isPreorder
            ? 'Lanjut'
            : isCartValid
              ? `Bayar ${formatRupiah(totals.grandTotal)}`
              : 'Bayar'}
        </Button>
      </div>
    </div>
  );
}
