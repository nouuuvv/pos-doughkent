import * as React from 'react';
import { KPIStats } from '@/types';

export interface KPIGridProps {
  stats: KPIStats;
}

export function KPIGrid({ stats }: KPIGridProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
      {/* 1. Today's Revenue */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col justify-between h-[124px] shadow-2xs">
        <div className="flex items-center justify-between text-on-surface-variant">
          <span className="text-xs md:text-sm font-medium">{stats.todayRevenue.label}</span>
          <span className="material-symbols-outlined text-[20px] text-on-surface-variant">payments</span>
        </div>
        <div>
          <div className="text-2xl md:text-[26px] font-semibold tracking-tight text-on-surface">
            {stats.todayRevenue.formatted}
          </div>
          <div className="flex items-center gap-1 mt-1 text-xs font-medium text-secondary">
            <span className="material-symbols-outlined text-[14px]">trending_up</span>
            <span>+{stats.todayRevenue.percentageChange}% vs yesterday</span>
          </div>
        </div>
      </div>

      {/* 2. Today's Orders */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col justify-between h-[124px] shadow-2xs">
        <div className="flex items-center justify-between text-on-surface-variant">
          <span className="text-xs md:text-sm font-medium">{stats.todayOrders.label}</span>
          <span className="material-symbols-outlined text-[20px] text-on-surface-variant">shopping_bag</span>
        </div>
        <div>
          <div className="text-2xl md:text-[26px] font-semibold tracking-tight text-on-surface">
            {stats.todayOrders.total}
          </div>
          <div className="flex items-center gap-1 mt-1 text-xs font-medium text-on-surface-variant">
            <span>{stats.todayOrders.pendingCount} pending fulfillment</span>
          </div>
        </div>
      </div>

      {/* 3. Pending Production */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col justify-between h-[124px] shadow-2xs">
        <div className="flex items-center justify-between text-on-surface-variant">
          <span className="text-xs md:text-sm font-medium">{stats.pendingProduction.label}</span>
          <span className="material-symbols-outlined text-[20px] text-on-surface-variant">bakery_dining</span>
        </div>
        <div>
          <div className="text-2xl md:text-[26px] font-semibold tracking-tight text-primary-container">
            {stats.pendingProduction.totalPieces}{' '}
            <span className="text-sm font-normal text-outline">pcs</span>
          </div>
          <div className="flex items-center gap-1 mt-1 text-xs font-medium text-error">
            <span className="material-symbols-outlined text-[14px]">warning</span>
            <span>{stats.pendingProduction.alertText}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

