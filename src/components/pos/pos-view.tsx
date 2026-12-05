'use client';

import * as React from 'react';
import { usePrintReceipt } from '@/components/receipt/print-receipt';
import { POSHeader } from './pos-header';
import { POSCatalog } from './pos-catalog';
import { POSCart } from './pos-cart';
import { POSMobileCartBar } from './pos-mobile-cart-bar';
import { POSPaymentModal } from './pos-payment-modal';
import { POSSuccessDialog } from './pos-success-dialog';
import { PosCartProvider, usePosCart } from './pos-cart-context';
import { usePosCheckout } from './use-pos-checkout';
import { usePosData } from './use-pos-data';
import { POSLoadError, POSLoadingSkeleton } from './pos-view-states';

export function POSView() {
  const data = usePosData();
  return (
    <PosCartProvider customers={data.customers}>
      <POSScreen data={data} />
    </PosCartProvider>
  );
}

function POSScreen({ data }: { data: ReturnType<typeof usePosData> }) {
  const { products, isLoading, loadError, retry } = data;
  const cart = usePosCart();
  const checkout = usePosCheckout();
  const { printReceipt } = usePrintReceipt();
  const [searchQuery, setSearchQuery] = React.useState('');
  const ready = !isLoading && !loadError;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg">
      <POSHeader searchQuery={searchQuery} onSearchChange={setSearchQuery} />

      {isLoading && <POSLoadingSkeleton />}
      {!isLoading && loadError && <POSLoadError message={loadError} onRetry={retry} />}

      {ready && (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <POSCatalog
              products={products}
              cartItems={cart.state.items}
              searchQuery={searchQuery}
              onClearSearch={() => setSearchQuery('')}
              onAddToCart={cart.add}
            />
          </main>

          <aside className="hidden min-h-0 w-80 shrink-0 border-l border-line md:flex md:flex-col lg:w-96">
            <POSCart
              isSubmitting={checkout.isSubmitting}
              onProceedToPayment={checkout.proceedToPayment}
            />
          </aside>
        </div>
      )}

      {ready && (
        <POSMobileCartBar
          isSubmitting={checkout.isSubmitting}
          onProceedToPayment={checkout.proceedToPayment}
        />
      )}

      <POSPaymentModal
        isOpen={checkout.isPaymentModalOpen}
        onClose={checkout.closePaymentModal}
        totals={cart.totals}
        customerDisplayName={cart.customerDisplayName}
        itemCount={cart.itemCount}
        isSubmitting={checkout.isSubmitting}
        errorMessage={checkout.checkoutError?.message}
        isRetryable={checkout.checkoutError?.isNetwork ?? false}
        onRetry={checkout.retryPayment}
        onConfirmPayment={checkout.confirmPayment}
      />

      <POSSuccessDialog
        isOpen={checkout.isReceiptModalOpen}
        order={checkout.lastConfirmedOrder}
        onNewTransaction={checkout.startNewTransaction}
        onPrintReceipt={() => {
          if (checkout.lastConfirmedOrder) printReceipt(checkout.lastConfirmedOrder);
        }}
      />
    </div>
  );
}
