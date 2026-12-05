'use client';

import * as React from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/ui/money';
import { formatRupiah } from '@/lib/transaction-calculations';
import { usePosCart } from './pos-cart-context';
import { POSCartItems } from './pos-cart-items';
import { POSCartChips } from './pos-cart-chips';

export interface POSCartProps {
  isSubmitting: boolean;
  onProceedToPayment: () => void;
  /** Lets the mobile drawer close itself after clearing. */
  onCleared?: () => void;
}

export function POSCart({ isSubmitting, onProceedToPayment, onCleared }: POSCartProps) {
  const { state, totals, itemCount, clear } = usePosCart();
  const { items, discountType } = state;
  const isCartValid = items.length > 0 && totals.grandTotal > 0;
  const showBreakdown = totals.discountAmount > 0 || totals.taxAmount > 0;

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

      <div className="min-h-0 flex-1 overflow-y-auto px-4">
        <POSCartItems />
      </div>

      <div className="shrink-0 border-t border-line bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
        <POSCartChips />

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
          </div>
        )}

        <div className="mb-3 flex items-baseline justify-between border-t border-line pt-2">
          <span className="text-sm font-medium text-ink-muted">Total</span>
          <Money value={totals.grandTotal} className="text-3xl font-bold text-ink" />
        </div>

        <Button
          variant="primary"
          size="lg"
          disabled={!isCartValid || isSubmitting}
          onClick={onProceedToPayment}
          className="h-12 w-full touch-manipulation"
        >
          {isCartValid ? `Bayar ${formatRupiah(totals.grandTotal)}` : 'Bayar'}
        </Button>
      </div>
    </div>
  );
}
