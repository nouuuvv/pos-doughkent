'use client';

import * as React from 'react';
import { Product } from '@/types';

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

  return (
    <div
      onClick={() => {
        if (isAvailable) {
          onAddToCart(product);
        }
      }}
      className={`group relative bg-surface-container-lowest border rounded-2xl overflow-hidden flex flex-col transition-all duration-150 shadow-2xs ${
        isAvailable
          ? 'border-outline-variant/60 hover:border-primary/60 hover:shadow-md cursor-pointer active:scale-[0.99]'
          : 'border-outline-variant/30 opacity-60 cursor-not-allowed select-none bg-surface-container-low/50'
      }`}
    >
      {/* Product Image Area */}
      <div className="relative w-full h-36 sm:h-40 bg-surface-container-low overflow-hidden">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            className={`w-full h-full object-cover transition-transform duration-300 ${
              isAvailable ? 'group-hover:scale-105' : 'grayscale'
            }`}
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-outline">
            <span className="material-symbols-outlined text-4xl">bakery_dining</span>
          </div>
        )}

        {/* Category Pill Tag */}
        <span className="absolute top-2.5 left-2.5 bg-surface-container-lowest/90 backdrop-blur-xs text-on-surface-variant text-[11px] font-semibold px-2 py-0.5 rounded-full shadow-2xs border border-outline-variant/30">
          {product.category}
        </span>

        {/* Stock / Availability Indicator */}
        <span
          className={`absolute top-2.5 right-2.5 text-[10px] font-bold px-2 py-0.5 rounded-full border shadow-2xs ${
            isAvailable
              ? 'bg-surface-container-lowest/95 text-secondary border-secondary/30'
              : 'bg-error-container text-on-error-container border-error/30'
          }`}
        >
          {isAvailable ? 'Tersedia' : 'Habis'}
        </span>

        {/* In Cart Indicator Overlay */}
        {cartQuantity > 0 && (
          <div className="absolute bottom-2 right-2 bg-primary text-on-primary text-xs font-bold px-2.5 py-1 rounded-full shadow-md flex items-center gap-1 animate-in zoom-in-75 duration-150">
            <span className="material-symbols-outlined text-[14px]">shopping_cart</span>
            <span>{cartQuantity} di keranjang</span>
          </div>
        )}
      </div>

      {/* Product Content Details */}
      <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
        <div>
          <h3 className="font-semibold text-sm text-on-surface line-clamp-1 group-hover:text-primary transition-colors">
            {product.name}
          </h3>
          {product.description && (
            <p className="text-[11px] text-on-surface-variant line-clamp-1 mt-0.5">
              {product.description}
            </p>
          )}
        </div>

        {/* Price and Add Action */}
        <div className="flex items-center justify-between pt-1 border-t border-outline-variant/20 mt-auto">
          <div>
            <span className="text-[10px] text-on-surface-variant uppercase tracking-wider block">
              Harga
            </span>
            <span className="font-bold text-sm md:text-base text-primary">
              {product.priceFormatted}
            </span>
          </div>

          <button
            type="button"
            disabled={!isAvailable}
            onClick={(e) => {
              e.stopPropagation();
              if (isAvailable) {
                onAddToCart(product);
              }
            }}
            aria-label={`Tambah ${product.name} ke pesanan`}
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all duration-150 shadow-2xs active:scale-95 ${
              isAvailable
                ? 'bg-primary-container text-on-primary hover:bg-surface-tint hover:shadow-sm cursor-pointer'
                : 'bg-surface-container-high text-outline cursor-not-allowed'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
          </button>
        </div>
      </div>
    </div>
  );
}
