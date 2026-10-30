'use client';

import * as React from 'react';
import { Customer } from '@/types';
import { LoyaltyBadge } from '@/components/ui/badge';

export interface POSCustomerSelectorProps {
  customers: Customer[];
  selectedCustomerId: string;
  isCustomCustomer: boolean;
  customCustomerName: string;
  customCustomerPhone: string;
  onSelectCustomer: (id: string) => void;
  onToggleCustomCustomer: (isCustom: boolean) => void;
  onChangeCustomName: (name: string) => void;
  onChangeCustomPhone: (phone: string) => void;
}

export function POSCustomerSelector({
  customers = [],
  selectedCustomerId,
  isCustomCustomer,
  customCustomerName,
  customCustomerPhone,
  onSelectCustomer,
  onToggleCustomCustomer,
  onChangeCustomName,
  onChangeCustomPhone,
}: POSCustomerSelectorProps) {
  const safeCustomers = Array.isArray(customers) ? customers : [];
  const selectedCustomer = safeCustomers.find((c) => c && c.id === selectedCustomerId);
  const isWalkIn = !selectedCustomerId;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[16px] text-primary">person</span>
          Pelanggan
        </label>
        {isWalkIn && (
          <button
            type="button"
            onClick={() => onToggleCustomCustomer(!isCustomCustomer)}
            className="text-xs font-semibold text-primary hover:text-primary-container transition-colors cursor-pointer"
          >
            {isCustomCustomer ? 'Tutup Catatan Pelanggan' : '+ Catat Nama (Opsional)'}
          </button>
        )}
      </div>

      <div className="space-y-2">
        {/* Customer Select Dropdown */}
        <div className="relative">
          <select
            value={selectedCustomerId}
            onChange={(e) => {
              const val = e.target.value;
              onSelectCustomer(val);
              if (val) {
                onToggleCustomCustomer(false);
              }
            }}
            className="w-full appearance-none bg-surface-container-low border border-outline-variant rounded-xl pl-3.5 pr-8 py-2 text-xs md:text-sm text-on-surface font-medium focus:border-primary focus:ring-1 focus:ring-primary outline-none cursor-pointer"
          >
            <option value="">Pelanggan Umum (Walk-in)</option>
            <optgroup label="Pelanggan Terdaftar">
              {safeCustomers.map((cust) => (
                <option key={cust.id} value={cust.id}>
                  {cust.name} {cust.phoneWhatsApp && cust.phoneWhatsApp !== '-' ? `(${cust.phoneWhatsApp})` : ''} — {cust.loyaltyTier}
                </option>
              ))}
            </optgroup>
          </select>
          <span className="material-symbols-outlined text-outline text-[18px] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
            arrow_drop_down
          </span>
        </div>

        {/* Preview: Registered Customer */}
        {selectedCustomer && (
          <div className="p-2.5 bg-surface-container-low/70 rounded-xl border border-outline-variant/40 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-full bg-surface-container-highest flex items-center justify-center text-primary font-bold text-xs shrink-0">
                {selectedCustomer.name.charAt(0)}
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-on-surface truncate">{selectedCustomer.name}</p>
                <p className="text-[11px] text-on-surface-variant truncate">
                  {selectedCustomer.phoneWhatsApp && selectedCustomer.phoneWhatsApp !== '-'
                    ? selectedCustomer.phoneWhatsApp
                    : 'Tanpa nomor telepon'}
                </p>
              </div>
            </div>
            <LoyaltyBadge tier={selectedCustomer.loyaltyTier} />
          </div>
        )}

        {/* Optional walk-in guest details form */}
        {isWalkIn && isCustomCustomer && (
          <div className="p-3 bg-surface-container-low/70 rounded-xl border border-outline-variant/50 space-y-2.5 animate-in fade-in duration-150">
            <div>
              <label className="block text-[10px] font-semibold text-on-surface-variant uppercase tracking-wider mb-1">
                Nama Tamu (Opsional)
              </label>
              <input
                type="text"
                value={customCustomerName}
                onChange={(e) => onChangeCustomName(e.target.value)}
                placeholder="Contoh: Budi Pratama"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-1.5 text-xs md:text-sm text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-on-surface-variant uppercase tracking-wider mb-1">
                No. WhatsApp / Telepon (Opsional)
              </label>
              <input
                type="text"
                value={customCustomerPhone}
                onChange={(e) => onChangeCustomPhone(e.target.value)}
                placeholder="Contoh: 0812-3456-7890"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-1.5 text-xs md:text-sm text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
