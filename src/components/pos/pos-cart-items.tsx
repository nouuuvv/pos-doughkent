'use client';

import * as React from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { Money } from '@/components/ui/money';
import { Stepper } from '@/components/ui/stepper';
import { notify } from '@/lib/notify';
import { usePosCart } from './pos-cart-context';

export function POSCartItems() {
  const { state, add, setQuantity } = usePosCart();
  const cartItems = state.items;

  if (cartItems.length === 0) {
    return <EmptyState message="Belum ada produk di pesanan." />;
  }

  return (
    <ul className="divide-y divide-line">
      {cartItems.map(({ product, quantity }) => (
        <li key={product.id} className="space-y-2 py-3">
          <div className="flex items-start justify-between gap-3">
            <p className="line-clamp-2 text-sm font-medium leading-snug text-ink">
              {product.name}
            </p>
            <Money
              value={product.price * quantity}
              className="shrink-0 text-sm font-semibold text-ink"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <Money value={product.price} className="text-xs text-ink-muted" />
            <Stepper
              value={quantity}
              min={0}
              onChange={(next) => {
                setQuantity(product.id, next);
                if (next === 0) {
                  notify.info(`${product.name} dihapus dari pesanan.`, {
                    action: {
                      label: 'Urungkan',
                      onClick: () => {
                        add(product);
                        if (quantity > 1) setQuantity(product.id, quantity);
                      },
                    },
                  });
                }
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
