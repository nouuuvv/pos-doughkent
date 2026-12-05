'use client';

import * as React from 'react';
import { LoyaltyBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { usePosCart } from './pos-cart-context';

export function POSCustomerSelector() {
  const { state, customers, selectCustomer, toggleCustomCustomer, setCustomName, setCustomPhone } =
    usePosCart();
  const {
    selectedCustomerId,
    isCustom: isCustomCustomer,
    customName: customCustomerName,
    customPhone: customCustomerPhone,
  } = state.customer;

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);
  const isWalkIn = !selectedCustomerId;

  return (
    <div className="space-y-4">
      <Select
        label="Pelanggan terdaftar"
        value={selectedCustomerId}
        onChange={(e) => selectCustomer(e.target.value)}
        className="h-11"
      >
        <option value="">Pelanggan Umum</option>
        {customers.map((cust) => (
          <option key={cust.id} value={cust.id}>
            {cust.name}
            {cust.phoneWhatsApp && cust.phoneWhatsApp !== '-' ? ` (${cust.phoneWhatsApp})` : ''}
          </option>
        ))}
      </Select>

      {selectedCustomer && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-subtle p-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">{selectedCustomer.name}</p>
            <p className="truncate text-xs text-ink-muted">
              {selectedCustomer.phoneWhatsApp && selectedCustomer.phoneWhatsApp !== '-'
                ? selectedCustomer.phoneWhatsApp
                : 'Tanpa nomor telepon'}
            </p>
          </div>
          <LoyaltyBadge tier={selectedCustomer.loyaltyTier} />
        </div>
      )}

      {isWalkIn && (
        <div className="space-y-3">
          <Button
            variant="secondary"
            size="md"
            className="h-11 w-full"
            onClick={() => toggleCustomCustomer(!isCustomCustomer)}
          >
            {isCustomCustomer ? 'Tutup nama tamu' : 'Catat nama tamu'}
          </Button>

          {isCustomCustomer && (
            <div className="space-y-3">
              <Input
                label="Nama tamu"
                value={customCustomerName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Nama pelanggan"
                className="h-11"
              />
              <Input
                label="No. WhatsApp / Telepon"
                type="tel"
                value={customCustomerPhone}
                onChange={(e) => setCustomPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="h-11"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
