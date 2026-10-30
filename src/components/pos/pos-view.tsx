'use client';

import * as React from 'react';
import Link from 'next/link';
import { Product, Customer, Order } from '@/types';
import { fetchProducts } from '@/lib/services/products-service';
import { fetchCustomers } from '@/lib/services/customers-service';
import {
  executePosCheckout,
  generateIdempotencyKey,
  mapReceiptJsonToOrder,
  CreateCheckoutPayload,
  CheckoutItemPayload,
  CheckoutError,
} from '@/lib/services/checkout-service';
import { POSCatalog, CartItem } from './pos-catalog';
import { POSCart } from './pos-cart';
import { POSMobileCartBar } from './pos-mobile-cart-bar';
import { POSPaymentModal, PaymentConfirmationData } from './pos-payment-modal';
import { ReceiptPreviewModal } from '@/components/orders/receipt-preview-modal';
import {
  calculateOrderTotals,
  formatRupiah,
  DiscountType,
} from '@/lib/transaction-calculations';

export interface POSViewProps {
  initialProducts?: Product[];
  initialCustomers?: Customer[];
}

export function POSView({ initialProducts = [], initialCustomers = [] }: POSViewProps) {
  // Idempotency & Checkout Session State
  const [idempotencyKey, setIdempotencyKey] = React.useState<string>(() => generateIdempotencyKey());
  const [pendingCheckoutPayload, setPendingCheckoutPayload] = React.useState<CreateCheckoutPayload | null>(null);
  const [checkoutError, setCheckoutError] = React.useState<{ message: string; isNetwork: boolean } | null>(null);
  const isSubmittingRef = React.useRef(false);

  // Supabase Data State
  const [products, setProducts] = React.useState<Product[]>(
    Array.isArray(initialProducts) ? initialProducts : []
  );
  const [customers, setCustomers] = React.useState<Customer[]>(
    Array.isArray(initialCustomers) ? initialCustomers : []
  );
  const [isLoading, setIsLoading] = React.useState(
    !initialProducts || initialProducts.length === 0
  );
  const [loadError, setLoadError] = React.useState<string | null>(null);

  // Cart Items State
  const [cartItems, setCartItems] = React.useState<CartItem[]>([]);

  // Customer State (Default: Pelanggan Umum -> empty string / customer_id = null)
  const [selectedCustomerId, setSelectedCustomerId] = React.useState<string>('');
  const [isCustomCustomer, setIsCustomCustomer] = React.useState(false);
  const [customCustomerName, setCustomCustomerName] = React.useState('');
  const [customCustomerPhone, setCustomCustomerPhone] = React.useState('');

  // Discount & Tax State
  const [discountType, setDiscountType] = React.useState<DiscountType>('PERCENT');
  const [discountValue, setDiscountValue] = React.useState<number>(0);
  const [taxRate, setTaxRate] = React.useState<number>(0);

  // Operational Notes & Schedule
  const [pickupSchedule, setPickupSchedule] = React.useState('Langsung di Tempat');
  const [orderNotes, setOrderNotes] = React.useState('');

  // Modals & Submission Flow
  const [isPaymentModalOpen, setIsPaymentModalOpen] = React.useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = React.useState(false);
  const [lastConfirmedOrder, setLastConfirmedOrder] = React.useState<Order | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Load products and customers from Supabase
  const loadPOSData = React.useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [fetchedProds, fetchedCusts] = await Promise.all([
        fetchProducts(),
        fetchCustomers(),
      ]);
      setProducts(Array.isArray(fetchedProds) ? fetchedProds : []);
      setCustomers(Array.isArray(fetchedCusts) ? fetchedCusts : []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat data kasir dari database';
      setLoadError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadPOSData();
  }, [loadPOSData]);

  // Reactive Totals Calculation
  const orderTotals = React.useMemo(() => {
    const items = cartItems.map((item) => ({
      unitPrice: item.product.price,
      quantity: item.quantity,
    }));
    return calculateOrderTotals({
      items,
      discountType,
      discountValue,
      taxRate,
    });
  }, [cartItems, discountType, discountValue, taxRate]);

  // Selected Customer display name
  const customerDisplayName = React.useMemo(() => {
    if (selectedCustomerId) {
      const reg = customers.find((c) => c.id === selectedCustomerId);
      if (reg) return reg.name;
    }
    if (isCustomCustomer && customCustomerName.trim()) {
      return customCustomerName.trim();
    }
    return 'Pelanggan Umum';
  }, [selectedCustomerId, isCustomCustomer, customCustomerName, customers]);

  // If the cashier backed out to modify the cart, clear stale pending checkout & assign new key
  const resetPendingCheckoutIfModified = React.useCallback(() => {
    if (pendingCheckoutPayload || checkoutError) {
      setPendingCheckoutPayload(null);
      setCheckoutError(null);
      setIdempotencyKey(generateIdempotencyKey());
    }
  }, [pendingCheckoutPayload, checkoutError]);

  // Cart actions: Only products with isAvailable = true can be added
  const handleAddToCart = React.useCallback(
    (product: Product) => {
      if (!product.isAvailable) return;
      resetPendingCheckoutIfModified();

      setCartItems((prev) => {
        const existingIdx = prev.findIndex((item) => item.product.id === product.id);
        if (existingIdx >= 0) {
          const next = [...prev];
          next[existingIdx] = {
            ...next[existingIdx],
            quantity: next[existingIdx].quantity + 1,
          };
          return next;
        }
        return [...prev, { product, quantity: 1 }];
      });
    },
    [resetPendingCheckoutIfModified]
  );

  const handleUpdateQuantity = React.useCallback(
    (productId: string, delta: number) => {
      resetPendingCheckoutIfModified();
      setCartItems((prev) => {
        return prev
          .map((item) => {
            if (item.product.id === productId) {
              const newQty = item.quantity + delta;
              return newQty > 0 ? { ...item, quantity: newQty } : null;
            }
            return item;
          })
          .filter((item): item is CartItem => item !== null);
      });
    },
    [resetPendingCheckoutIfModified]
  );

  const handleRemoveItem = React.useCallback(
    (productId: string) => {
      resetPendingCheckoutIfModified();
      setCartItems((prev) => prev.filter((item) => item.product.id !== productId));
    },
    [resetPendingCheckoutIfModified]
  );

  const handleClearCart = React.useCallback(() => {
    setCartItems([]);
    setDiscountValue(0);
    setTaxRate(0);
    setOrderNotes('');
    setPendingCheckoutPayload(null);
    setCheckoutError(null);
    setIdempotencyKey(generateIdempotencyKey());
  }, []);

  // Customer selection & form callbacks (ensure stale checkout payloads are invalidated)
  const handleSelectCustomer = React.useCallback(
    (id: string) => {
      resetPendingCheckoutIfModified();
      setSelectedCustomerId(id);
      if (id) {
        setIsCustomCustomer(false);
      }
    },
    [resetPendingCheckoutIfModified]
  );

  const handleToggleCustomCustomer = React.useCallback(
    (isCustom: boolean) => {
      resetPendingCheckoutIfModified();
      setIsCustomCustomer(isCustom);
      if (isCustom) {
        setSelectedCustomerId('');
      }
    },
    [resetPendingCheckoutIfModified]
  );

  const handleChangeCustomName = React.useCallback(
    (name: string) => {
      resetPendingCheckoutIfModified();
      setCustomCustomerName(name);
    },
    [resetPendingCheckoutIfModified]
  );

  const handleChangeCustomPhone = React.useCallback(
    (phone: string) => {
      resetPendingCheckoutIfModified();
      setCustomCustomerPhone(phone);
    },
    [resetPendingCheckoutIfModified]
  );

  const handleChangePickupSchedule = React.useCallback(
    (schedule: string) => {
      resetPendingCheckoutIfModified();
      setPickupSchedule(schedule);
    },
    [resetPendingCheckoutIfModified]
  );

  const handleChangeOrderNotes = React.useCallback(
    (notes: string) => {
      resetPendingCheckoutIfModified();
      setOrderNotes(notes);
    },
    [resetPendingCheckoutIfModified]
  );

  const handleChangeDiscountType = React.useCallback(
    (type: DiscountType) => {
      resetPendingCheckoutIfModified();
      setDiscountType(type);
    },
    [resetPendingCheckoutIfModified]
  );

  const handleChangeDiscountValue = React.useCallback(
    (val: number) => {
      resetPendingCheckoutIfModified();
      setDiscountValue(val);
    },
    [resetPendingCheckoutIfModified]
  );

  const handleChangeTaxRate = React.useCallback(
    (rate: number) => {
      resetPendingCheckoutIfModified();
      setTaxRate(rate);
    },
    [resetPendingCheckoutIfModified]
  );

  // Proceed from Order Summary to Payment
  const handleProceedToPayment = React.useCallback(() => {
    if (cartItems.length === 0 || orderTotals.grandTotal < 0) return;
    setIsPaymentModalOpen(true);
  }, [cartItems.length, orderTotals.grandTotal]);

  // Confirm Payment & Complete Transaction via Atomic Supabase RPC (Fase 4A)
  const handleConfirmPayment = React.useCallback(
    async (paymentData: PaymentConfirmationData) => {
      if (isSubmittingRef.current || isSubmitting || cartItems.length === 0) return;

      isSubmittingRef.current = true;
      setIsSubmitting(true);
      setCheckoutError(null);

      try {
        let payloadToSubmit: CreateCheckoutPayload;

        // Idempotency rule: if pendingCheckoutPayload is already recorded (e.g. retry from network glitch),
        // reuse the exact same idempotencyKey AND identical payload!
        if (pendingCheckoutPayload) {
          payloadToSubmit = pendingCheckoutPayload;
        } else {
          // Identify customer: Registered (UUID) vs Walk-in (null)
          let custId: string | null = null;
          let custName: string | null = null;
          let custPhone: string | null = null;

          const hasSelectedCustomer = Boolean(selectedCustomerId && selectedCustomerId.trim() !== '');

          if (hasSelectedCustomer) {
            custId = selectedCustomerId.trim();
            const regCust = customers.find((c) => c.id === custId);
            custName = regCust?.name?.trim() || null;
            custPhone =
              regCust?.phoneWhatsApp && regCust.phoneWhatsApp !== '-'
                ? regCust.phoneWhatsApp.trim()
                : null;
          } else if (isCustomCustomer && customCustomerName.trim()) {
            custId = null;
            custName = customCustomerName.trim();
            custPhone = customCustomerPhone.trim() || null;
          } else {
            custId = null;
            custName = 'Pelanggan Umum';
            custPhone = null;
          }

          // Items array sending ONLY product_id and quantity
          const itemsPayload: CheckoutItemPayload[] = cartItems.map((item) => ({
            product_id: item.product.id,
            quantity: item.quantity,
          }));

          payloadToSubmit = {
            idempotencyKey,
            customerId: custId,
            customerName: custName,
            customerPhone: custPhone,
            items: itemsPayload,
            discountType,
            discountValue,
            taxRate,
            paymentMethod: paymentData.method,
            paymentMethodLabel: paymentData.methodLabel,
            paymentMethodDescription: paymentData.methodDescription || null,
            cashReceived:
              paymentData.method === 'TUNAI' ? (paymentData.cashReceived ?? null) : null,
            notes: orderNotes.trim() || null,
          };

          setPendingCheckoutPayload(payloadToSubmit);
        }

        // Execute Supabase atomic checkout RPC with active session
        const receiptJson = await executePosCheckout(payloadToSubmit);

        // Map authoritative figures directly from server JSON receipt
        const confirmedOrder = mapReceiptJsonToOrder(receiptJson, pickupSchedule);

        // Success: Reset cart ONLY after database confirmation
        setCartItems([]);
        setOrderNotes('');
        setDiscountValue(0);
        setTaxRate(0);
        if (isCustomCustomer) {
          setCustomCustomerName('');
          setCustomCustomerPhone('');
          setIsCustomCustomer(false);
        }
        setSelectedCustomerId('');

        // Clean checkout session and generate new idempotency key for next order
        setPendingCheckoutPayload(null);
        setCheckoutError(null);
        setIdempotencyKey(generateIdempotencyKey());

        // Close payment modal and display official database receipt preview
        setIsPaymentModalOpen(false);
        setLastConfirmedOrder(confirmedOrder);
        setIsReceiptModalOpen(true);
      } catch (err: unknown) {
        const isNet = err instanceof CheckoutError ? err.isNetworkError : false;
        const msg =
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan sistem saat memproses transaksi di database.';

        if (process.env.NODE_ENV !== 'production') {
          if (err instanceof CheckoutError) {
            console.error(
              `[POS View Checkout Error] Code: ${err.code || 'N/A'} | Message: ${err.message}${err.details ? ` | Details: ${err.details}` : ''}`
            );
          } else {
            console.error('[POS View Checkout Error]:', err);
          }
        }

        setCheckoutError({ message: msg, isNetwork: isNet });

        // If the error was a non-network database error, clear the stale pending payload so the cashier can re-adjust cleanly
        if (!isNet) {
          setPendingCheckoutPayload(null);
          setIdempotencyKey(generateIdempotencyKey());
        }
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    },
    [
      isSubmitting,
      cartItems,
      pendingCheckoutPayload,
      selectedCustomerId,
      isCustomCustomer,
      customCustomerName,
      customCustomerPhone,
      customers,
      idempotencyKey,
      discountType,
      discountValue,
      taxRate,
      orderNotes,
      pickupSchedule,
    ]
  );

  const handleRetryPayment = React.useCallback(() => {
    if (!pendingCheckoutPayload) return;
    handleConfirmPayment({
      method: pendingCheckoutPayload.paymentMethod,
      methodLabel: pendingCheckoutPayload.paymentMethodLabel,
      methodDescription: pendingCheckoutPayload.paymentMethodDescription || undefined,
      cashReceived: pendingCheckoutPayload.cashReceived ?? undefined,
    });
  }, [pendingCheckoutPayload, handleConfirmPayment]);

  const handleClosePaymentModal = React.useCallback(() => {
    if (isSubmitting) return;
    setIsPaymentModalOpen(false);
    if (!checkoutError?.isNetwork) {
      setCheckoutError(null);
      setPendingCheckoutPayload(null);
      setIdempotencyKey(generateIdempotencyKey());
    }
  }, [isSubmitting, checkoutError]);

  const handleStartNewTransaction = React.useCallback(() => {
    setIsReceiptModalOpen(false);
    setLastConfirmedOrder(null);
  }, []);

  return (
    <div className="space-y-6">
      {/* POS Top Bar Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-[30px] font-bold text-on-surface tracking-tight leading-tight">
              Kasir POS
            </h1>
            <span className="bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold px-2.5 py-0.5 rounded-full">
              Transaksi Cepat
            </span>
          </div>
          <p className="text-xs md:text-sm text-on-surface-variant mt-1">
            Pilih produk Supabase, tinjau ringkasan pesanan, dan selesaikan pembayaran counter.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/orders"
            className="px-3.5 py-2 bg-surface-container-low hover:bg-surface-container-high border border-outline-variant text-on-surface rounded-xl text-xs md:text-sm font-semibold transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">receipt_long</span>
            Riwayat Transaksi
          </Link>
        </div>
      </div>

      {/* Success Notification Banner */}
      {lastConfirmedOrder && !isReceiptModalOpen && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]">check</span>
            </div>
            <div>
              <p className="font-bold text-emerald-950 text-sm md:text-base">
                Transaksi {lastConfirmedOrder.orderNumber} Berhasil ({lastConfirmedOrder.totalAmountFormatted})!
              </p>
              <p className="text-xs text-emerald-800">
                {lastConfirmedOrder.customerName} • {lastConfirmedOrder.paymentMethod} • Status:{' '}
                <span className="font-bold uppercase">LUNAS</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setIsReceiptModalOpen(true)}
              className="flex-1 sm:flex-initial px-3.5 py-1.5 bg-white border border-emerald-300 text-emerald-900 rounded-lg text-xs font-semibold hover:bg-emerald-100/60 transition-colors flex items-center justify-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">print</span>
              <span>Cetak Ulang Struk</span>
            </button>
            <button
              type="button"
              onClick={() => setLastConfirmedOrder(null)}
              className="px-3 py-1.5 text-xs text-emerald-800 hover:text-emerald-950 font-semibold cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* LOADING STATE */}
      {isLoading && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-pulse">
          <div className="lg:col-span-7 xl:col-span-8 space-y-4">
            <div className="h-14 bg-surface-container-low rounded-2xl" />
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-64 bg-surface-container-low rounded-2xl" />
              ))}
            </div>
          </div>
          <div className="hidden lg:block lg:col-span-5 xl:col-span-4 h-96 bg-surface-container-low rounded-2xl" />
        </div>
      )}

      {/* ERROR STATE */}
      {!isLoading && loadError && (
        <div className="p-10 bg-surface-container-lowest border border-outline-variant rounded-2xl text-center flex flex-col items-center justify-center gap-3">
          <span className="material-symbols-outlined text-3xl text-error">error_outline</span>
          <p className="font-bold text-base text-on-surface">Gagal Memuat Data Kasir</p>
          <p className="text-xs text-on-surface-variant max-w-md">{loadError}</p>
          <button
            onClick={loadPOSData}
            className="mt-2 px-4 py-2 bg-primary-container text-on-primary font-bold text-xs rounded-xl shadow-xs hover:bg-surface-tint transition-all cursor-pointer flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {/* Two-Column Responsive Layout */}
      {!isLoading && !loadError && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Product Catalog (7 cols on lg, 8 cols on xl) */}
          <div className="lg:col-span-7 xl:col-span-8">
            <POSCatalog
              products={products}
              cartItems={cartItems}
              onAddToCart={handleAddToCart}
            />
          </div>

          {/* Right Column: Order Summary (Desktop only, sticky) */}
          <div className="hidden lg:block lg:col-span-5 xl:col-span-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)]">
            <POSCart
              cartItems={cartItems}
              customers={customers}
              selectedCustomerId={selectedCustomerId}
              isCustomCustomer={isCustomCustomer}
              customCustomerName={customCustomerName}
              customCustomerPhone={customCustomerPhone}
              pickupSchedule={pickupSchedule}
              orderNotes={orderNotes}
              discountType={discountType}
              discountValue={discountValue}
              taxRate={taxRate}
              totals={orderTotals}
              isSubmitting={isSubmitting}
              onSelectCustomer={handleSelectCustomer}
              onToggleCustomCustomer={handleToggleCustomCustomer}
              onChangeCustomName={handleChangeCustomName}
              onChangeCustomPhone={handleChangeCustomPhone}
              onChangePickupSchedule={handleChangePickupSchedule}
              onChangeOrderNotes={handleChangeOrderNotes}
              onChangeDiscountType={handleChangeDiscountType}
              onChangeDiscountValue={handleChangeDiscountValue}
              onChangeTaxRate={handleChangeTaxRate}
              onUpdateQuantity={handleUpdateQuantity}
              onRemoveItem={handleRemoveItem}
              onClearCart={handleClearCart}
              onProceedToPayment={handleProceedToPayment}
            />
          </div>
        </div>
      )}

      {/* Mobile Sticky Bottom Cart Bar */}
      {!isLoading && !loadError && (
        <POSMobileCartBar
          cartItems={cartItems}
          totals={orderTotals}
          customers={customers}
          selectedCustomerId={selectedCustomerId}
          isCustomCustomer={isCustomCustomer}
          customCustomerName={customCustomerName}
          customCustomerPhone={customCustomerPhone}
          pickupSchedule={pickupSchedule}
          orderNotes={orderNotes}
          discountType={discountType}
          discountValue={discountValue}
          taxRate={taxRate}
          isSubmitting={isSubmitting}
          onSelectCustomer={handleSelectCustomer}
          onToggleCustomCustomer={handleToggleCustomCustomer}
          onChangeCustomName={handleChangeCustomName}
          onChangeCustomPhone={handleChangeCustomPhone}
          onChangePickupSchedule={handleChangePickupSchedule}
          onChangeOrderNotes={handleChangeOrderNotes}
          onChangeDiscountType={handleChangeDiscountType}
          onChangeDiscountValue={handleChangeDiscountValue}
          onChangeTaxRate={handleChangeTaxRate}
          onUpdateQuantity={handleUpdateQuantity}
          onRemoveItem={handleRemoveItem}
          onClearCart={handleClearCart}
          onProceedToPayment={handleProceedToPayment}
        />
      )}

      {/* Modal: Payment Method & Confirmation */}
      <POSPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={handleClosePaymentModal}
        totals={orderTotals}
        customerDisplayName={customerDisplayName}
        itemCount={cartItems.reduce((acc, it) => acc + it.quantity, 0)}
        isSubmitting={isSubmitting}
        errorMessage={checkoutError?.message}
        isRetryable={checkoutError?.isNetwork ?? false}
        onRetry={handleRetryPayment}
        onConfirmPayment={handleConfirmPayment}
      />

      {/* Modal: Receipt Preview & Printing */}
      <ReceiptPreviewModal
        isOpen={isReceiptModalOpen}
        onClose={() => setIsReceiptModalOpen(false)}
        order={lastConfirmedOrder}
        onNewTransaction={handleStartNewTransaction}
      />
    </div>
  );
}
