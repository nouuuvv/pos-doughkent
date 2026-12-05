'use client';

import * as React from 'react';
import { Product } from '@/types';
import { Money } from '@/components/ui/money';

export interface POSProductCardProps {
  product: Product;
  cartQuantity?: number;
  onAddToCart: (product: Product) => void;
}

export function POSProductCard({
  product,
  cartQuantity = 0,
  onAddToCart,
}: POSProductCardProps) {
  const isAvailable = Boolean(product.isAvailable);
  const initial = product.name.trim().charAt(0).toUpperCase() || '?';

  return (
    <button
      type="button"
      disabled={!isAvailable}
      onClick={() => onAddToCart(product)}
      className={`group flex w-full flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 rounded-lg touch-manipulation ${
        isAvailable ? 'cursor-pointer active:opacity-85' : 'cursor-not-allowed opacity-60'
      }`}
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-subtle md:aspect-[4/3] md:max-h-[150px]">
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
            className={`flex size-full items-center justify-center text-2xl font-semibold text-ink-muted ${
              isAvailable ? '' : 'grayscale'
            }`}
          >
            {initial}
          </div>
        )}

        {cartQuantity > 0 && isAvailable && (
          <span
            aria-label={`${cartQuantity} di pesanan`}
            className="absolute right-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-semibold text-white tabular-nums"
          >
            {cartQuantity}
          </span>
        )}

        {!isAvailable && (
          <span className="absolute bottom-2 left-2 rounded-full bg-ink/80 px-2 py-0.5 text-xs font-medium text-white">
            Habis
          </span>
        )}
      </div>

      <div className="mt-2 space-y-0.5">
        <p className="line-clamp-2 text-sm font-medium leading-snug text-ink">
          {product.name}
        </p>
        <Money value={product.price} className="block text-sm font-semibold text-ink" />
      </div>
    </button>
  );
}
