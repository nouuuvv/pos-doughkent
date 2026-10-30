'use client';

import * as React from 'react';
import { Order, OrderItem, PaymentStatus } from '@/types';
import { mockCustomers, mockProducts } from '@/lib/mock-data';
import { formatRupiah } from '@/lib/transaction-calculations';

export interface CreateOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateOrder: (newOrder: Order) => void;
}

interface DraftLineItem {
  id: string;
  productId: string;
  quantity: number;
}

export function CreateOrderModal({
  isOpen,
  onClose,
  onCreateOrder,
}: CreateOrderModalProps) {
  // Form State
  const [selectedCustomerId, setSelectedCustomerId] = React.useState<string>('');
  const [customCustomerName, setCustomCustomerName] = React.useState('');
  const [customCustomerPhone, setCustomCustomerPhone] = React.useState('');
  const [isCustomCustomer, setIsCustomCustomer] = React.useState(false);

  const draftCountRef = React.useRef(2);

  const [lineItems, setLineItems] = React.useState<DraftLineItem[]>([
    { id: 'draft-initial-1', productId: mockProducts[0].id, quantity: 2 },
  ]);

  const [pickupTime, setPickupTime] = React.useState('Hari Ini, 15:00 WIB');
  const [paymentStatus, setPaymentStatus] = React.useState<PaymentStatus>('UNPAID');
  const [orderNotes, setOrderNotes] = React.useState('');

  // Selected customer info
  const selectedCustomer = mockCustomers.find((c) => c.id === selectedCustomerId);

  // Line item helpers
  const handleAddLineItem = () => {
    const availableProduct =
      mockProducts.find((p) => !lineItems.some((li) => li.productId === p.id)) ||
      mockProducts[0];
    draftCountRef.current += 1;
    const newId = `draft-item-${draftCountRef.current}`;
    setLineItems((prev) => [
      ...prev,
      { id: newId, productId: availableProduct.id, quantity: 1 },
    ]);
  };

  const handleRemoveLineItem = (id: string) => {
    if (lineItems.length === 1) return; // Keep at least one
    setLineItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleProductChange = (id: string, newProductId: string) => {
    setLineItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, productId: newProductId } : item))
    );
  };

  const handleQuantityChange = (id: string, delta: number) => {
    setLineItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const newQty = Math.max(1, item.quantity + delta);
          return { ...item, quantity: newQty };
        }
        return item;
      })
    );
  };

  // Financial Calculations
  const calculatedItems: OrderItem[] = lineItems.map((item) => {
    const product = mockProducts.find((p) => p.id === item.productId) || mockProducts[0];
    const totalPrice = product.price * item.quantity;
    return {
      id: `item-${item.id}`,
      productId: product.id,
      productName: product.name,
      quantity: item.quantity,
      unitPrice: product.price,
      totalPrice,
    };
  });

  const totalAmount = calculatedItems.reduce((sum, item) => sum + item.totalPrice, 0);
  const totalAmountFormatted = formatRupiah(totalAmount);
  const itemsSummary = calculatedItems
    .map((item) => `${item.quantity}x ${item.productName}`)
    .join(', ');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const customerName = selectedCustomer
      ? selectedCustomer.name
      : isCustomCustomer && customCustomerName.trim()
      ? customCustomerName.trim()
      : 'Pelanggan Umum';

    const customerPhone = selectedCustomer
      ? selectedCustomer.phoneWhatsApp
      : isCustomCustomer && customCustomerPhone.trim()
      ? customCustomerPhone.trim()
      : undefined;

    const customerEmail = selectedCustomer ? selectedCustomer.email : undefined;

    const uniqueTimestamp = `${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const newOrderNumber = `#ORD-${Math.floor(2100 + Math.random() * 899)}`;
    const nowIso = new Date().toISOString();

    const newOrder: Order = {
      id: `ord-${uniqueTimestamp}`,
      orderNumber: newOrderNumber,
      customerName,
      customerId: selectedCustomerId || undefined,
      customerPhone,
      customerEmail,
      itemsSummary,
      items: calculatedItems,
      subtotal: totalAmount,
      subtotalFormatted: totalAmountFormatted,
      totalAmount,
      totalAmountFormatted,
      pickupDate: 'Hari ini',
      pickupTime: pickupTime.trim() || 'Langsung di Tempat',
      productionStatus: 'PENDING',
      paymentStatus,
      paymentMethod: paymentStatus === 'PAID' ? 'Tunai / QRIS' : 'Belum Ditentukan',
      paymentAmount: paymentStatus === 'PAID' ? totalAmount : undefined,
      paymentAmountFormatted: paymentStatus === 'PAID' ? totalAmountFormatted : undefined,
      paidAt: paymentStatus === 'PAID' ? nowIso : undefined,
      notes: orderNotes.trim() || undefined,
      createdAt: nowIso,
    };

    onCreateOrder(newOrder);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 transition-opacity duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        role="dialog"
        aria-modal="true"
      >
        <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col animate-in zoom-in-95 duration-200 overflow-hidden">
          {/* Modal Header */}
          <div className="p-5 border-b border-outline-variant/30 flex items-center justify-between bg-surface-container-lowest sticky top-0 z-10">
            <div>
              <h2 className="text-xl font-bold text-on-surface tracking-tight">Buat Pesanan Baru (Modal)</h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Tambahkan pesanan manual donat artisan ke sistem transaksi.
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-full hover:bg-surface-container-high text-on-surface-variant transition-colors cursor-pointer"
              aria-label="Tutup modal"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          {/* Modal Form Body */}
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
            {/* 1. Customer Selection */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Pelanggan
                </label>
                <button
                  type="button"
                  onClick={() => setIsCustomCustomer(!isCustomCustomer)}
                  className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  {isCustomCustomer ? '← Pilih dari Daftar Pelanggan' : '+ Catat Nama Khusus'}
                </button>
              </div>

              {!isCustomCustomer ? (
                <div className="space-y-2">
                  <div className="relative">
                    <select
                      value={selectedCustomerId}
                      onChange={(e) => setSelectedCustomerId(e.target.value)}
                      className="w-full appearance-none bg-surface-container-lowest border border-outline-variant rounded-xl pl-3.5 pr-8 py-2 text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none cursor-pointer"
                    >
                      <option value="">Pelanggan Umum (Walk-in)</option>
                      <optgroup label="Pelanggan Terdaftar">
                        {mockCustomers.map((cust) => (
                          <option key={cust.id} value={cust.id}>
                            {cust.name} ({cust.phoneWhatsApp}) — Level: {cust.loyaltyTier}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <span className="material-symbols-outlined text-outline text-[18px] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      arrow_drop_down
                    </span>
                  </div>

                  {selectedCustomer && (
                    <div className="p-3 bg-surface-container-low rounded-xl border border-outline-variant/40 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-surface-container-highest flex items-center justify-center text-primary font-bold">
                          {selectedCustomer.name.charAt(0)}
                        </div>
                        <div>
                          <p className="font-semibold text-on-surface">{selectedCustomer.name}</p>
                          <p className="text-on-surface-variant">{selectedCustomer.phoneWhatsApp}</p>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-semibold text-[11px]">
                        {selectedCustomer.loyaltyTier}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-on-surface-variant mb-1">
                      Nama Pelanggan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={customCustomerName}
                      onChange={(e) => setCustomCustomerName(e.target.value)}
                      placeholder="Contoh: Budi Raharjo"
                      className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3.5 py-2 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-on-surface-variant mb-1">
                      Telepon / WhatsApp (Opsional)
                    </label>
                    <input
                      type="text"
                      value={customCustomerPhone}
                      onChange={(e) => setCustomCustomerPhone(e.target.value)}
                      placeholder="Contoh: 0812-3456-7890"
                      className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3.5 py-2 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 2. Order Items Builder */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Daftar Produk Pesanan
                </label>
                <button
                  type="button"
                  onClick={handleAddLineItem}
                  className="text-xs font-bold text-primary hover:text-primary-container flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">add_circle</span>
                  Tambah Menu Lain
                </button>
              </div>

              <div className="space-y-2.5">
                {lineItems.map((item) => {
                  const product =
                    mockProducts.find((p) => p.id === item.productId) || mockProducts[0];
                  const lineSubtotal = product.price * item.quantity;

                  return (
                    <div
                      key={item.id}
                      className="p-3 bg-surface rounded-xl border border-outline-variant/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                    >
                      {/* Product Selector */}
                      <div className="flex-1 w-full sm:w-auto">
                        <select
                          value={item.productId}
                          onChange={(e) => handleProductChange(item.id, e.target.value)}
                          className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3 py-1.5 text-xs md:text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none cursor-pointer font-medium"
                        >
                          {mockProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.priceFormatted}) • Stok: {p.currentStock}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Quantity Stepper & Line Subtotal */}
                      <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-4">
                        <div className="flex items-center border border-outline-variant rounded-lg bg-surface-container-lowest overflow-hidden">
                          <button
                            type="button"
                            onClick={() => handleQuantityChange(item.id, -1)}
                            disabled={item.quantity <= 1}
                            className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high disabled:opacity-40 cursor-pointer"
                            aria-label="Kurangi kuantitas"
                          >
                            <span className="material-symbols-outlined text-[16px]">remove</span>
                          </button>
                          <span className="w-9 text-center text-xs font-bold text-on-surface">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleQuantityChange(item.id, 1)}
                            className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high cursor-pointer"
                            aria-label="Tambah kuantitas"
                          >
                            <span className="material-symbols-outlined text-[16px]">add</span>
                          </button>
                        </div>

                        <span className="text-xs md:text-sm font-bold text-on-surface min-w-[90px] text-right">
                          {formatRupiah(lineSubtotal)}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleRemoveLineItem(item.id)}
                          disabled={lineItems.length <= 1}
                          className="p-1.5 rounded-lg text-outline hover:text-error hover:bg-error-container/20 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                          aria-label="Hapus produk"
                        >
                          <span className="material-symbols-outlined text-[18px]">delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3. Operational Details: Pickup Time & Payment */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                  Jadwal Pengambilan
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={pickupTime}
                    onChange={(e) => setPickupTime(e.target.value)}
                    placeholder="Contoh: Hari Ini, 15:30 WIB"
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl pl-9 pr-3.5 py-2 text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                  />
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[18px]">
                    schedule
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                  Status Pembayaran
                </label>
                <div className="relative">
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                    className="w-full appearance-none bg-surface-container-lowest border border-outline-variant rounded-xl pl-9 pr-8 py-2 text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary outline-none cursor-pointer font-medium"
                  >
                    <option value="UNPAID">Belum Dibayar</option>
                    <option value="PAID">Lunas (Tunai / QRIS)</option>
                  </select>
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[18px]">
                    payments
                  </span>
                  <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-outline text-[18px] pointer-events-none">
                    arrow_drop_down
                  </span>
                </div>
              </div>
            </div>

            {/* 4. Notes */}
            <div>
              <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                Catatan Pesanan (Opsional)
              </label>
              <textarea
                rows={2}
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="Contoh: Kotak pita hampers, lilin ulang tahun, pisah nota..."
                className="w-full bg-surface-container-lowest border border-outline-variant rounded-xl px-3.5 py-2 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none resize-none"
              />
            </div>

            {/* 5. Total Summary Banner */}
            <div className="p-4 bg-surface-container-low rounded-xl border border-outline-variant/40 flex items-center justify-between">
              <div>
                <p className="text-xs text-on-surface-variant">Total Pesanan ({calculatedItems.length} menu)</p>
                <p className="text-xl font-black text-primary">{totalAmountFormatted}</p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-primary/10 text-primary">
                {paymentStatus === 'PAID' ? 'Status: LUNAS' : 'Status: BELUM DIBAYAR'}
              </span>
            </div>

            {/* Modal Actions */}
            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:bg-surface-container-high rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 bg-primary-container text-on-primary hover:bg-surface-tint rounded-xl text-xs sm:text-sm font-bold transition-all shadow-sm active:scale-[0.98] flex items-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">check</span>
                <span>Buat Pesanan</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
