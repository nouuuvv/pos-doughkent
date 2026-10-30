import * as React from 'react';
import Link from 'next/link';
import { TopProductSummary } from '@/types';

export interface TopProductsCardProps {
  products: TopProductSummary[];
}

export function TopProductsCard({ products }: TopProductsCardProps) {
  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-xl shadow-2xs overflow-hidden flex flex-col">
      <div className="p-4 md:p-5 flex items-center justify-between border-b border-outline-variant/30">
        <div>
          <h3 className="font-semibold text-base md:text-lg text-on-surface">Top Products</h3>
          <p className="text-xs text-on-surface-variant mt-0.5">Best performing items today</p>
        </div>
        <Link
          href="/products"
          className="text-xs font-semibold text-primary hover:text-primary-container transition-colors"
        >
          Catalog
        </Link>
      </div>

      <div className="p-4 md:p-5 flex-1 flex flex-col justify-between divide-y divide-outline-variant/20">
        {products.map((item, idx) => (
          <div key={item.id} className={`flex items-center justify-between ${idx === 0 ? 'pb-3' : 'py-3'} last:pb-0`}>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-surface-container-high flex items-center justify-center text-primary text-xs font-semibold shrink-0">
                #{idx + 1}
              </div>
              <div className="min-w-0">
                <p className="text-xs md:text-sm font-semibold text-on-surface truncate">
                  {item.name}
                </p>
                <p className="text-[11px] text-on-surface-variant">
                  {item.category} • {item.soldCount} sold
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xs md:text-sm font-semibold text-primary">
                {item.revenueFormatted}
              </p>
              <p className="text-[11px] text-secondary font-medium flex items-center justify-end gap-0.5">
                <span className="material-symbols-outlined text-[13px]">trending_up</span>
                +{item.growthPercentage}%
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

