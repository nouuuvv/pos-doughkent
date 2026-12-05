'use client';

import * as React from 'react';
import type { Order } from '@/types';
import {
  executePosCheckout,
  generateIdempotencyKey,
  mapReceiptJsonToOrder,
  CreateCheckoutPayload,
  CheckoutItemPayload,
  CheckoutError,
} from '@/lib/services/checkout-service';
import type { PaymentConfirmationData } from './pos-payment-modal';
import { usePosCart } from './pos-cart-context';

/** Checkout session moved verbatim from pos-view.tsx. Any behavior change here is a bug. */
export function usePosCheckout() {
  const cart = usePosCart();
  const { state, customers, totals: orderTotals, resetAfterCheckout, editListenerRef } = cart;
  const cartItems = state.items;
  const {
    selectedCustomerId,
    isCustom: isCustomCustomer,
    customName: customCustomerName,
    customPhone: customCustomerPhone,
  } = state.customer;
  const { discountType, discountValue, taxRate, notes: orderNotes, pickupSchedule } = state;

  // Idempotency & Checkout Session State
  const [idempotencyKey, setIdempotencyKey] = React.useState<string>(() => generateIdempotencyKey());
  const [pendingCheckoutPayload, setPendingCheckoutPayload] = React.useState<CreateCheckoutPayload | null>(null);
  const [checkoutError, setCheckoutError] = React.useState<{ message: string; isNetwork: boolean } | null>(null);
  const isSubmittingRef = React.useRef(false);

  // Modals & Submission Flow
  const [isPaymentModalOpen, setIsPaymentModalOpen] = React.useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = React.useState(false);
  const [lastConfirmedOrder, setLastConfirmedOrder] = React.useState<Order | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // If the cashier backed out to modify the cart, clear stale pending checkout & assign new key
  const resetPendingCheckoutIfModified = React.useCallback(() => {
    if (pendingCheckoutPayload || checkoutError) {
      setPendingCheckoutPayload(null);
      setCheckoutError(null);
      setIdempotencyKey(generateIdempotencyKey());
    }
  }, [pendingCheckoutPayload, checkoutError]);

  // The cart provider calls this before every edit.
  React.useEffect(() => {
    editListenerRef.current = resetPendingCheckoutIfModified;
  }, [editListenerRef, resetPendingCheckoutIfModified]);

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
        resetAfterCheckout(isCustomCustomer);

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
      resetAfterCheckout,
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

  return {
    isSubmitting,
    checkoutError,
    isPaymentModalOpen,
    isReceiptModalOpen,
    lastConfirmedOrder,
    proceedToPayment: handleProceedToPayment,
    confirmPayment: handleConfirmPayment,
    retryPayment: handleRetryPayment,
    closePaymentModal: handleClosePaymentModal,
    startNewTransaction: handleStartNewTransaction,
    openReceipt: () => setIsReceiptModalOpen(true),
    closeReceipt: () => setIsReceiptModalOpen(false),
    dismissLastOrder: () => setLastConfirmedOrder(null),
  };
}
