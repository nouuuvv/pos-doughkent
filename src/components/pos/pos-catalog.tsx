'use client';

import * as React from 'react';
import { Product } from '@/types';
import type { CartItem } from '@/lib/pos/cart-reducer';
import { Segmented } from '@/components/ui/segmented';
import { EmptyState } from '@/components/ui/empty-state';
import { POSProductCard } from './pos-product-card';

export interface POSCatalogProps {
  products: Product[];
  cartItems: CartItem[];
  searchQuery: string;
  onClearSearch: () => void;
  onAddToCart: (product: Product) => void;
}

export function POSCatalog({
  products,
  cartItems,
  searchQuery,
  onClearSearch,
  onAddToCart,
}: POSCatalogProps) {
  const [activeCategory, setActiveCategory] = React.useState<string>('ALL');

  const categoryOptions = React.useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return [
      { value: 'ALL', label: 'Semua' },
      ...Array.from(set).map((cat) => ({ value: cat, label: cat })),
    ];
  }, [products]);

  const cartQuantityMap = React.useMemo(() => {
    const map = new Map<string, number>();
    cartItems.forEach((item) => map.set(item.product.id, item.quantity));
    return map;
  }, [cartItems]);

  const filteredProducts = React.useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    return products.filter((product) => {
      if (activeCategory !== 'ALL' && product.category !== activeCategory) return false;
      if (!query) return true;
      return (
        (product.name?.toLowerCase().includes(query) ?? false) ||
        (product.category?.toLowerCase().includes(query) ?? false) ||
        (product.sku?.toLowerCase().includes(query) ?? false)
      );
    });
  }, [products, activeCategory, searchQuery]);

  const hasFilter = Boolean(searchQuery.trim()) || activeCategory !== 'ALL';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 bg-surface px-4">
        <Segmented
          variant="tabs"
          size="lg"
          aria-label="Kategori produk"
          options={categoryOptions}
          value={activeCategory}
          onChange={setActiveCategory}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-24 md:p-4 md:pb-4">
        {filteredProducts.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(168px,1fr))] md:gap-4">
            {filteredProducts.map((product) => (
              <POSProductCard
                key={product.id}
                product={product}
                cartQuantity={cartQuantityMap.get(product.id) || 0}
                onAddToCart={onAddToCart}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            message="Tidak ada produk yang cocok."
            actionLabel={hasFilter ? 'Reset filter' : undefined}
            onAction={
              hasFilter
                ? () => {
                    onClearSearch();
                    setActiveCategory('ALL');
                  }
                : undefined
            }
          />
        )}
      </div>
    </div>
  );
}
