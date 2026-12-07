'use client';

import * as React from 'react';
import { usePrintReceipt } from '@/components/receipt/print-receipt';
import { useScreenLock } from '@/context/screen-lock-context';
import { useUser } from '@/context/user-context';
import { can } from '@/lib/auth/permissions';
import { useStoreSettings } from '@/context/store-settings-context';
import { POSHeader } from './pos-header';
import { POSCatalog } from './pos-catalog';
import { POSCart, type PosOrderMode } from './pos-cart';
import { POSMobileCartBar } from './pos-mobile-cart-bar';
import { POSPaymentModal } from './pos-payment-modal';
import { POSSuccessDialog } from './pos-success-dialog';
import { POSPreorderSuccessDialog } from './pos-preorder-success-dialog';
import { PreorderSheet } from './preorder-sheet';
import { usePosPreorder } from './pos-preorder-state';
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
  const { role, permissions } = useUser();
  const settings = useStoreSettings();
  const cart = usePosCart();
  const checkout = usePosCheckout();
  const { printReceipt } = usePrintReceipt();
  const { setIdlePaused } = useScreenLock();
  const [searchQuery, setSearchQuery] = React.useState('');
  const [orderMode, setOrderMode] = React.useState<PosOrderMode>('LANGSUNG');
  const [isPreorderSheetOpen, setIsPreorderSheetOpen] = React.useState(false);
  const canPreorder = can(role, 'pos.preorder', permissions);
  const preorder = usePosPreorder({
    customers: data.customers,
    selectedCustomerId: cart.state.customer.selectedCustomerId,
    defaultDeliveryFee: settings?.preorder_config?.default_delivery_fee ?? 0,
    cartItems: cart.state.items,
    discountType: cart.state.discountType,
    discountValue: cart.state.discountValue,
    taxRate: cart.state.taxRate,
    notes: cart.state.notes,
    onSuccessResetCart: () => cart.clear(),
  });
  const ready = !isLoading && !loadError;

  React.useEffect(() => {
    setIdlePaused(checkout.isPaymentModalOpen || checkout.isSubmitting);
    return () => setIdlePaused(false);
  }, [checkout.isPaymentModalOpen, checkout.isSubmitting, setIdlePaused]);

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
              isSubmitting={orderMode === 'PREORDER' ? preorder.isSubmitting : checkout.isSubmitting}
              onProceedToPayment={checkout.proceedToPayment}
              canPreorder={canPreorder}
              orderMode={orderMode}
              onOrderModeChange={setOrderMode}
              preorderDraft={preorder.draft}
              onOpenPreorderSheet={() => setIsPreorderSheetOpen(true)}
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

      <PreorderSheet
        open={isPreorderSheetOpen}
        onClose={() => setIsPreorderSheetOpen(false)}
        draft={preorder.draft}
        errors={preorder.errors}
        warnings={preorder.warnings}
        isSubmitting={preorder.isSubmitting}
        onDraftChange={preorder.updateDraft}
        onCustomerSelected={preorder.prefillAddressForCustomer}
        onSubmit={preorder.submitPreorder}
      />

      <POSPreorderSuccessDialog
        order={preorder.savedOrder}
        onNewOrder={preorder.startNewPreorder}
        onPrintNota={(ord) => printReceipt(ord)}
      />
    </div>
  );
}
