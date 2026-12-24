'use client';

import * as React from 'react';
import { Check, Minus, Plus } from 'lucide-react';
import { Product } from '@/types';
import { Money } from '@/components/ui/money';
import { formatRupiah } from '@/lib/transaction-calculations';
import { triggerHaptic } from '@/lib/haptics';

export interface POSProductCardProps {
  product: Product;
  cartQuantity?: number;
  onAddToCart: (product: Product) => void;
  onIncrement?: (product: Product) => void;
  onDecrement?: (product: Product) => void;
}

export const POSProductCard = React.memo(function POSProductCard({
  product,
  cartQuantity = 0,
  onAddToCart,
  onIncrement,
  onDecrement,
}: POSProductCardProps) {
  const isAvailable = Boolean(product.isAvailable);
  const isSelected = isAvailable && cartQuantity > 0;
  const initial = product.name.trim().charAt(0).toUpperCase() || '?';

  const ariaLabel = isSelected
    ? `${product.name}, ${formatRupiah(product.price)}, ${cartQuantity} di pesanan`
    : `${product.name}, ${formatRupiah(product.price)}`;

  return (
    <div
      className={`group flex w-full flex-col rounded-xl border p-2 transition-all duration-150 ${
        isSelected
          ? 'border-accent bg-accent-soft/40 ring-2 ring-accent/80 ring-offset-1 ring-offset-bg shadow-sm'
          : isAvailable
            ? 'border-line bg-surface hover:shadow-sm'
            : 'border-line bg-surface opacity-60'
      }`}
    >
      <button
        type="button"
        disabled={!isAvailable}
        aria-label={ariaLabel}
        onClick={() => {
          triggerHaptic('tap');
          onAddToCart(product);
        }}
        className={`flex w-full flex-col text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 touch-manipulation ${
          isAvailable
            ? 'cursor-pointer transition-transform duration-75 active:scale-[0.97] motion-reduce:active:scale-100'
            : 'cursor-not-allowed'
        }`}
      >
        <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-subtle md:aspect-[4/3]">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              alt={product.name}
              loading="lazy"
              className={`size-full object-cover ${isAvailable ? '' : 'grayscale'}`}
            />
          ) : (
            <div
              aria-hidden="true"
              className={`flex size-full items-center justify-center bg-gradient-to-br from-subtle to-line/60 text-2xl font-semibold text-ink-muted ${
                isAvailable ? '' : 'grayscale'
              }`}
            >
              {initial}
            </div>
          )}

          {/* Selected overlay */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 flex items-center justify-center bg-ink/40 transition-opacity duration-150 motion-reduce:transition-none ${
              isSelected ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {isSelected && (
              <>
                <span className="absolute right-2 top-2 flex size-5 items-center justify-center rounded-full bg-accent text-on-accent shadow-sm">
                  <Check className="size-3.5 stroke-[2.5]" />
                </span>
                <span
                  key={cartQuantity}
                  className="text-2xl font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] tabular-nums animate-[motion-qty-pop_180ms_ease-out] animate-qty-pop"
                >
                  x{cartQuantity}
                </span>
              </>
            )}
          </div>

          {!isAvailable && (
            <span className="absolute bottom-2 left-2 rounded-full bg-ink/80 px-2 py-0.5 text-xs font-medium text-white">
              Habis
            </span>
          )}
        </div>

        <div className="mt-2 space-y-0.5 px-0.5">
          <p className="line-clamp-2 text-sm font-medium leading-snug text-ink">
            {product.name}
          </p>
          <Money
            value={product.price}
            className="block text-sm font-semibold text-ink tabular-nums"
          />
        </div>
      </button>

      {isSelected && (
        <div
          className="mt-2 flex items-center justify-between gap-1 border-t border-line/60 pt-2"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Kurangi"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic('tap');
              onDecrement?.(product);
            }}
            className="flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:bg-subtle active:scale-95 transition-transform duration-75 motion-reduce:active:scale-100 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <Minus className="size-4" />
          </button>
          <span className="text-sm font-semibold text-ink tabular-nums">{cartQuantity}</span>
          <button
            type="button"
            aria-label="Tambah"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic('tap');
              (onIncrement ?? onAddToCart)(product);
            }}
            className="flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:bg-subtle active:scale-95 transition-transform duration-75 motion-reduce:active:scale-100 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <Plus className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
});
