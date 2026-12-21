'use client';

import * as React from 'react';
import { ChevronUp, X } from 'lucide-react';
import { Money } from '@/components/ui/money';
import { POSCart } from './pos-cart';
import { usePosCart } from './pos-cart-context';

export interface POSMobileCartBarProps {
  isSubmitting: boolean;
  onProceedToPayment: () => void;
}

export function POSMobileCartBar({ isSubmitting, onProceedToPayment }: POSMobileCartBarProps) {
  const { state, totals, itemCount } = usePosCart();
  const [isOpen, setIsOpen] = React.useState(false);

  if (state.items.length === 0 && isOpen) {
    setIsOpen(false);
  }

  React.useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  if (state.items.length === 0) return null;

  return (
    <>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 md:hidden">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="flex h-12 w-full items-center justify-between rounded-lg bg-accent px-4 text-sm font-medium text-on-accent transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 motion-reduce:transition-none touch-manipulation"
        >
          <span className="tabular-nums">
            {itemCount} item &middot; <Money value={totals.grandTotal} />
          </span>
          <span className="flex items-center gap-1 font-semibold">
            Lihat Pesanan
            <ChevronUp className="size-4" />
          </span>
        </button>
      </div>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pesanan"
          className="fixed inset-0 z-40 flex flex-col justify-end md:hidden"
        >
          <div
            aria-hidden="true"
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 bg-ink/40"
          />
          <div className="relative z-10 flex h-[90dvh] w-full flex-col overflow-hidden rounded-t-lg border-t border-line bg-surface shadow-xl">
            <div className="flex h-12 shrink-0 items-center justify-end border-b border-line px-2">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Tutup pesanan"
                className="flex size-11 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 touch-manipulation"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <POSCart
                isSubmitting={isSubmitting}
                onCleared={() => setIsOpen(false)}
                onProceedToPayment={() => {
                  setIsOpen(false);
                  onProceedToPayment();
                }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
