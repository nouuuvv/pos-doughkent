'use client';

import * as React from 'react';
import { Customer } from '@/types';
import { CartItem } from './pos-catalog';
import { POSCustomerSelector } from './pos-customer-selector';
import { CalculationResult, DiscountType } from '@/lib/transaction-calculations';

export interface POSCartProps {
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

export function POSCart({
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
}: POSCartProps) {
  const [showAdjustments, setShowAdjustments] = React.useState(false);

  const safeCartItems = Array.isArray(cartItems) ? cartItems : [];
  const safeCustomers = Array.isArray(customers) ? customers : [];

  // Total items in cart
  const totalItemCount = React.useMemo(() => {
    return safeCartItems.reduce((sum, item) => sum + (item?.quantity || 0), 0);
  }, [safeCartItems]);

  const isCartValid = safeCartItems.length > 0 && (totals?.grandTotal || 0) > 0;

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl shadow-2xs flex flex-col h-full overflow-hidden">
      {/* Cart Header */}
      <div className="p-4 border-b border-outline-variant/30 flex items-center justify-between bg-surface-container-low/50">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[20px] text-primary">shopping_bag</span>
          <h2 className="font-bold text-base text-on-surface">Ringkasan Pesanan</h2>
          <span className="bg-primary-container text-on-primary text-xs font-bold px-2 py-0.5 rounded-full">
            {totalItemCount} item
          </span>
        </div>

        {safeCartItems.length > 0 && (
          <button
            type="button"
            onClick={onClearCart}
            className="text-xs font-semibold text-outline hover:text-error transition-colors flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]">delete_sweep</span>
            Kosongkan
          </button>
        )}
      </div>

      {/* Cart Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* 1. Customer Selection (Pelanggan Umum as default) */}
        <POSCustomerSelector
          customers={safeCustomers}
          selectedCustomerId={selectedCustomerId}
          isCustomCustomer={isCustomCustomer}
          customCustomerName={customCustomerName}
          customCustomerPhone={customCustomerPhone}
          onSelectCustomer={onSelectCustomer}
          onToggleCustomCustomer={onToggleCustomCustomer}
          onChangeCustomName={onChangeCustomName}
          onChangeCustomPhone={onChangeCustomPhone}
        />

        {/* 2. Cart Items List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider block">
              Daftar Produk
            </label>
            {safeCartItems.length > 0 && (
              <span className="text-[11px] text-on-surface-variant font-medium">
                {safeCartItems.length} jenis donat
              </span>
            )}
          </div>

          {safeCartItems.length > 0 ? (
            <div className="space-y-2 divide-y divide-outline-variant/20 bg-surface rounded-xl border border-outline-variant/30 p-2.5">
              {safeCartItems.map(({ product, quantity }) => {
                const itemSubtotal = product.price * quantity;
                const itemSubtotalFormatted = `Rp ${itemSubtotal.toLocaleString('id-ID')}`;

                return (
                  <div
                    key={product.id}
                    className="pt-2 first:pt-0 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-xs md:text-sm text-on-surface truncate">
                        {product.name}
                      </p>
                      <p className="text-[11px] text-on-surface-variant">
                        @ {product.priceFormatted}
                      </p>
                    </div>

                    {/* Quantity Controls & Line Price */}
                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="flex items-center border border-outline-variant rounded-lg bg-surface-container-lowest overflow-hidden">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(product.id, -1)}
                          className="w-7 h-7 flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high transition-colors cursor-pointer"
                          aria-label={`Kurangi ${product.name}`}
                        >
                          <span className="material-symbols-outlined text-[14px]">remove</span>
                        </button>
                        <span className="w-7 text-center text-xs font-bold text-on-surface">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(product.id, 1)}
                          className="w-7 h-7 flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high transition-colors cursor-pointer"
                          aria-label={`Tambah ${product.name}`}
                        >
                          <span className="material-symbols-outlined text-[14px]">add</span>
                        </button>
                      </div>

                      <span className="font-semibold text-xs text-on-surface min-w-[70px] text-right">
                        {itemSubtotalFormatted}
                      </span>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(product.id)}
                        className="p-1 text-outline hover:text-error transition-colors cursor-pointer"
                        aria-label={`Hapus ${product.name}`}
                      >
                        <span className="material-symbols-outlined text-[16px]">close</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-6 bg-surface rounded-xl border border-dashed border-outline-variant/60 text-center flex flex-col items-center justify-center gap-1.5 text-on-surface-variant">
              <span className="material-symbols-outlined text-3xl text-outline">shopping_cart</span>
              <p className="text-xs font-semibold text-on-surface">Keranjang Kosong</p>
              <p className="text-[11px] text-on-surface-variant max-w-[200px]">
                Pilih produk dari katalog di sebelah kiri untuk menambahkan ke pesanan ini.
              </p>
            </div>
          )}
        </div>

        {/* 3. Optional Discount & Tax (PPN) Controls */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowAdjustments(!showAdjustments)}
            className="w-full flex items-center justify-between text-xs font-bold text-on-surface-variant hover:text-primary transition-colors py-1 cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">percent</span>
              Diskon &amp; PPN (Opsional)
            </span>
            <span className="material-symbols-outlined text-[18px]">
              {showAdjustments ? 'expand_less' : 'expand_more'}
            </span>
          </button>

          {showAdjustments && (
            <div className="mt-2 p-3 bg-surface-container-low/70 rounded-xl border border-outline-variant/50 space-y-3 animate-in fade-in duration-150">
              {/* Discount Input */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-on-surface">
                    Diskon Pesanan
                  </label>
                  <div className="flex items-center bg-surface-container-lowest rounded-lg border border-outline-variant p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => onChangeDiscountType('PERCENT')}
                      className={`px-2 py-0.5 rounded-md font-bold cursor-pointer transition-colors ${
                        discountType === 'PERCENT'
                          ? 'bg-primary-container text-on-primary'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      % Persen
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeDiscountType('FIXED')}
                      className={`px-2 py-0.5 rounded-md font-bold cursor-pointer transition-colors ${
                        discountType === 'FIXED'
                          ? 'bg-primary-container text-on-primary'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      Rp Nominal
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max={discountType === 'PERCENT' ? 100 : totals.subtotal}
                    value={discountValue || ''}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      onChangeDiscountValue(val);
                    }}
                    placeholder={discountType === 'PERCENT' ? 'Contoh: 10 (%)' : 'Contoh: 10000 (Rp)'}
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg pl-3 pr-10 py-1.5 text-xs text-on-surface font-medium focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-outline">
                    {discountType === 'PERCENT' ? '%' : 'Rp'}
                  </span>
                </div>
                {totals.discountAmount > 0 && (
                  <p className="text-[10px] text-emerald-700 font-medium mt-1">
                    Potongan: -{totals.discountAmountFormatted}
                  </p>
                )}
              </div>

              {/* Tax / PPN Percentage Input */}
              <div>
                <label className="block text-[11px] font-semibold text-on-surface mb-1">
                  PPN / Pajak (Opsional, Default 0%)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={taxRate || ''}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      onChangeTaxRate(val);
                    }}
                    placeholder="Contoh: 11 (%)"
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg pl-3 pr-8 py-1.5 text-xs text-on-surface font-medium focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-outline">
                    %
                  </span>
                </div>
                {totals.taxAmount > 0 && (
                  <p className="text-[10px] text-on-surface-variant font-medium mt-1">
                    Pajak PPN: +{totals.taxAmountFormatted}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 4. Optional Operational Notes & Pickup Schedule */}
        <div className="space-y-3 pt-1">
          <div>
            <label className="block text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-1">
              Jadwal Pengambilan (Opsional)
            </label>
            <div className="relative">
              <input
                type="text"
                value={pickupSchedule}
                onChange={(e) => onChangePickupSchedule(e.target.value)}
                placeholder="Contoh: Langsung di Tempat / Hari ini 15:30 WIB"
                className="w-full bg-surface-container-low border border-outline-variant rounded-xl pl-8 pr-3 py-1.5 text-xs md:text-sm text-on-surface font-medium focus:border-primary focus:ring-1 focus:ring-primary outline-none"
              />
              <span className="material-symbols-outlined text-outline text-[16px] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                schedule
              </span>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-on-surface-variant uppercase tracking-wider mb-1">
              Catatan Pesanan (Opsional)
            </label>
            <textarea
              rows={2}
              value={orderNotes}
              onChange={(e) => onChangeOrderNotes(e.target.value)}
              placeholder="Contoh: Lilin ulang tahun, pita hampers, pisah kotak..."
              className="w-full bg-surface-container-low border border-outline-variant rounded-xl px-3 py-1.5 text-xs md:text-sm text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none resize-none"
            />
          </div>
        </div>
      </div>

      {/* Cart Footer: Totals and Selanjutnya Button */}
      <div className="p-4 border-t border-outline-variant/30 bg-surface-container-low/40 space-y-3">
        {/* Transparent Calculation Breakdown */}
        <div className="space-y-1 text-xs">
          <div className="flex justify-between text-on-surface-variant">
            <span>Subtotal</span>
            <span className="font-medium text-on-surface">{totals.subtotalFormatted}</span>
          </div>

          {totals.discountAmount > 0 && (
            <div className="flex justify-between text-emerald-800">
              <span>
                Diskon {discountType === 'PERCENT' ? `(${totals.discountValue}%)` : ''}
              </span>
              <span className="font-semibold">-{totals.discountAmountFormatted}</span>
            </div>
          )}

          {totals.taxAmount > 0 && (
            <div className="flex justify-between text-on-surface-variant">
              <span>PPN ({totals.taxRate}%)</span>
              <span className="font-medium text-on-surface">+{totals.taxAmountFormatted}</span>
            </div>
          )}

          <div className="flex justify-between text-sm md:text-base font-bold text-on-surface pt-1.5 border-t border-outline-variant/20">
            <span>Total Pembayaran</span>
            <span className="text-primary text-lg font-black">{totals.grandTotalFormatted}</span>
          </div>
        </div>

        <button
          type="button"
          disabled={!isCartValid || isSubmitting}
          onClick={onProceedToPayment}
          className="w-full py-3 px-4 bg-primary-container text-on-primary font-bold text-sm md:text-base rounded-xl hover:bg-surface-tint disabled:opacity-50 disabled:pointer-events-none transition-all shadow-md active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>Selanjutnya</span>
          <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
        </button>
      </div>
    </div>
  );
}
