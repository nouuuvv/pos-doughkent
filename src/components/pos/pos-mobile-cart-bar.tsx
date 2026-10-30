'use client';

import * as React from 'react';
import { Customer } from '@/types';
import { CartItem } from './pos-catalog';
import { POSCart } from './pos-cart';
import { CalculationResult, DiscountType } from '@/lib/transaction-calculations';

export interface POSMobileCartBarProps {
  cartItems: CartItem[];
  customers: Customer[];
  selectedCustomerId: string;
  isCustomCustomer: boolean;
  customCustomerName: string;
  customCustomerPhone: string;
  pickupSchedule: string;
  orderNotes: string;
  discountType: DiscountType;
  discountValue: number;
  taxRate: number;
  totals: CalculationResult;
  isSubmitting?: boolean;
  onSelectCustomer: (id: string) => void;
  onToggleCustomCustomer: (isCustom: boolean) => void;
  onChangeCustomName: (name: string) => void;
  onChangeCustomPhone: (phone: string) => void;
  onChangePickupSchedule: (schedule: string) => void;
  onChangeOrderNotes: (notes: string) => void;
  onChangeDiscountType: (type: DiscountType) => void;
  onChangeDiscountValue: (val: number) => void;
  onChangeTaxRate: (rate: number) => void;
  onUpdateQuantity: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onProceedToPayment: () => void;
}

export function POSMobileCartBar({
  cartItems = [],
  customers = [],
  selectedCustomerId,
  isCustomCustomer,
  customCustomerName,
  customCustomerPhone,
  pickupSchedule,
  orderNotes,
  discountType,
  discountValue,
  taxRate,
  totals,
  isSubmitting = false,
  onSelectCustomer,
  onToggleCustomCustomer,
  onChangeCustomName,
  onChangeCustomPhone,
  onChangePickupSchedule,
  onChangeOrderNotes,
  onChangeDiscountType,
  onChangeDiscountValue,
  onChangeTaxRate,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onProceedToPayment,
}: POSMobileCartBarProps) {
  const [isDrawerOpen, setIsDrawerOpen] = React.useState(false);

  const safeCartItems = Array.isArray(cartItems) ? cartItems : [];
  const safeCustomers = Array.isArray(customers) ? customers : [];

  const totalItemCount = React.useMemo(() => {
    return safeCartItems.reduce((sum, item) => sum + (item?.quantity || 0), 0);
  }, [safeCartItems]);

  // Lock body scroll when mobile cart drawer is open
  React.useEffect(() => {
    if (isDrawerOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isDrawerOpen]);

  // Close drawer if cart becomes empty
  React.useEffect(() => {
    if (cartItems.length === 0 && isDrawerOpen) {
      setIsDrawerOpen(false);
    }
  }, [cartItems.length, isDrawerOpen]);

  if (cartItems.length === 0) return null;

  return (
    <>
      {/* Fixed Sticky Mobile Bar (Visible on mobile/tablet, hidden on desktop lg+) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-md border-t border-outline-variant/60 shadow-2xl p-3 sm:px-6">
        <div className="flex items-center justify-between gap-3 max-w-lg mx-auto">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
              <span className="material-symbols-outlined text-[16px] text-primary">
                shopping_cart
              </span>
              <span className="font-semibold text-on-surface">
                {totalItemCount} {totalItemCount === 1 ? 'Produk' : 'Produk'}
              </span>
            </div>
            <p className="text-base sm:text-lg font-black text-primary tracking-tight">
              {totals.grandTotalFormatted}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            className="px-5 py-2.5 bg-primary-container text-on-primary font-bold text-xs sm:text-sm rounded-xl hover:bg-surface-tint active:scale-[0.98] transition-all shadow-md flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <span>Lihat Pesanan</span>
            <span className="material-symbols-outlined text-[18px]">arrow_upward</span>
          </button>
        </div>
      </div>

      {/* Mobile Cart Drawer (Bottom Sheet) */}
      {isDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsDrawerOpen(false)}
            aria-hidden="true"
          />

          {/* Drawer Sheet */}
          <div className="relative w-full max-h-[88vh] bg-surface-container-lowest rounded-t-3xl border-t border-outline-variant shadow-2xl z-10 flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-200">
            {/* Sheet Handle & Close */}
            <div className="pt-3 pb-2 px-4 flex items-center justify-between border-b border-outline-variant/30 bg-surface-container-low/60">
              <div className="w-10 h-1 bg-outline-variant rounded-full mx-auto absolute left-1/2 -translate-x-1/2 top-2" />
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-primary">
                  shopping_bag
                </span>
                <span className="text-sm font-bold text-on-surface">Pesanan Anda</span>
              </div>
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high"
                aria-label="Tutup Keranjang"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Content using reusable POSCart inside the sheet */}
            <div className="flex-1 overflow-y-auto">
              <POSCart
                cartItems={safeCartItems}
                customers={safeCustomers}
                selectedCustomerId={selectedCustomerId}
                isCustomCustomer={isCustomCustomer}
                customCustomerName={customCustomerName}
                customCustomerPhone={customCustomerPhone}
                pickupSchedule={pickupSchedule}
                orderNotes={orderNotes}
                discountType={discountType}
                discountValue={discountValue}
                taxRate={taxRate}
                totals={totals}
                isSubmitting={isSubmitting}
                onSelectCustomer={onSelectCustomer}
                onToggleCustomCustomer={onToggleCustomCustomer}
                onChangeCustomName={onChangeCustomName}
                onChangeCustomPhone={onChangeCustomPhone}
                onChangePickupSchedule={onChangePickupSchedule}
                onChangeOrderNotes={onChangeOrderNotes}
                onChangeDiscountType={onChangeDiscountType}
                onChangeDiscountValue={onChangeDiscountValue}
                onChangeTaxRate={onChangeTaxRate}
                onUpdateQuantity={onUpdateQuantity}
                onRemoveItem={onRemoveItem}
                onClearCart={() => {
                  onClearCart();
                  setIsDrawerOpen(false);
                }}
                onProceedToPayment={() => {
                  setIsDrawerOpen(false);
                  onProceedToPayment();
                }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
