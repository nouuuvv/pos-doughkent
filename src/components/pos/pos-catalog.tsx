'use client';

import * as React from 'react';
import { Product } from '@/types';
import { POSProductCard } from './pos-product-card';

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface POSCatalogProps {
  products?: Product[];
  cartItems?: CartItem[];
  onAddToCart: (product: Product) => void;
}

export function POSCatalog({
  products = [],
  cartItems = [],
  onAddToCart,
}: POSCatalogProps) {
  const safeProducts = Array.isArray(products) ? products : [];
  const safeCartItems = Array.isArray(cartItems) ? cartItems : [];

  const [searchQuery, setSearchQuery] = React.useState('');
  const [activeCategory, setActiveCategory] = React.useState<string>('ALL');

  // Compute categories dynamically
  const categories = React.useMemo(() => {
    const set = new Set<string>();
    safeProducts.forEach((p) => {
      if (p && p.category) set.add(p.category);
    });
    return ['ALL', ...Array.from(set)];
  }, [safeProducts]);

  // Quantity lookup map for fast rendering
  const cartQuantityMap = React.useMemo(() => {
    const map = new Map<string, number>();
    safeCartItems.forEach((item) => {
      if (item && item.product) {
        map.set(item.product.id, item.quantity);
      }
    });
    return map;
  }, [safeCartItems]);

  // Filtered products based on search and category
  const filteredProducts = React.useMemo(() => {
    return safeProducts.filter((product) => {
      if (!product) return false;

      // 1. Category filter
      if (activeCategory !== 'ALL' && product.category !== activeCategory) {
        return false;
      }

      // 2. Search query filter
      if (searchQuery.trim() !== '') {
        const query = searchQuery.toLowerCase().trim();
        const matchesName = product.name?.toLowerCase().includes(query) ?? false;
        const matchesCategory = product.category?.toLowerCase().includes(query) ?? false;
        const matchesDesc = product.description?.toLowerCase().includes(query) ?? false;
        const matchesSku = product.sku?.toLowerCase().includes(query) ?? false;
        if (!matchesName && !matchesCategory && !matchesDesc && !matchesSku) {
          return false;
        }
      }

      return true;
    });
  }, [safeProducts, activeCategory, searchQuery]);

  return (
    <div className="space-y-4 pb-28 lg:pb-0">
      {/* Search & Category Filter Bar */}
      <div className="bg-surface-container-lowest p-3.5 sm:p-4 rounded-2xl border border-outline-variant shadow-2xs space-y-3">
        {/* Search Input */}
        <div className="relative">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-outline text-[20px] pointer-events-none">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari donat artisan, hampers, atau kategori..."
            className="w-full pl-10 pr-9 py-2 bg-surface-container-low border border-outline-variant rounded-xl text-xs md:text-sm text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-shadow"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface p-1 rounded-md cursor-pointer"
              aria-label="Hapus pencarian"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          )}
        </div>

        {/* Category Pills */}
        <div className="flex overflow-x-auto hide-scrollbar gap-2 pb-0.5">
          {categories.map((cat) => {
            const isActive = activeCategory === cat;
            const count =
              cat === 'ALL'
                ? safeProducts.length
                : safeProducts.filter((p) => p && p.category === cat).length;

            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all duration-150 cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  isActive
                    ? 'bg-primary-container text-on-primary font-semibold shadow-2xs'
                    : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high border border-outline-variant/40'
                }`}
              >
                <span>{cat === 'ALL' ? 'Semua Produk' : cat}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    isActive
                      ? 'bg-surface-tint text-on-primary'
                      : 'bg-surface-container-highest text-on-surface-variant'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Product Grid */}
      {filteredProducts.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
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
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant p-10 text-center flex flex-col items-center justify-center gap-2">
          <span className="material-symbols-outlined text-4xl text-outline">search_off</span>
          <p className="font-semibold text-sm text-on-surface">Tidak ada produk yang cocok</p>
          <p className="text-xs text-on-surface-variant max-w-sm">
            Coba ubah kata kunci pencarian atau pilih kategori lain di atas.
          </p>
          {(searchQuery || activeCategory !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveCategory('ALL');
              }}
              className="mt-2 px-3.5 py-1.5 bg-surface-container-high hover:bg-surface-container-highest text-primary font-semibold text-xs rounded-lg transition-colors cursor-pointer"
            >
              Atur Ulang Filter
            </button>
          )}
        </div>
      )}
    </div>
  );
}
