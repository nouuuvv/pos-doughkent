import * as React from 'react';
import type { Metadata } from 'next';
import { getAdminClient } from '@/lib/supabase/admin';
import { isValidReceiptShareToken } from '@/lib/receipt/receipt-text';
import { PublicReceiptView } from '@/components/receipt/public-receipt-view';
import { formatRupiah } from '@/lib/transaction-calculations';
import type { Order } from '@/types';
import type { ReceiptConfig, StoreSettings } from '@/types/settings';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Struk Digital | Puri Donuts',
  robots: { index: false, follow: false },
};

function NotFoundView() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg p-4">
      <div className="w-full max-w-sm rounded-lg border border-line bg-surface p-6 text-center space-y-2">
        <h1 className="text-base font-semibold text-ink">Struk tidak ditemukan</h1>
        <p className="text-sm text-ink-muted">
          Tautan struk ini tidak valid atau sudah tidak berlaku.
        </p>
      </div>
    </main>
  );
}

export default async function PublicReceiptPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!isValidReceiptShareToken(token)) {
    return <NotFoundView />;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminAny = getAdminClient() as any;

  const { data: share } = await adminAny
    .from('receipt_shares')
    .select('order_id, revoked_at')
    .eq('token', token)
    .maybeSingle();

  if (!share || share.revoked_at) {
    return <NotFoundView />;
  }

  const [{ data: orderRow }, { data: itemRows }, { data: storeRow }] = await Promise.all([
    adminAny
      .from('orders')
      .select(
        'order_number, created_at, customer_name, subtotal, discount_amount, tax_amount, total, payment_method, payment_method_label, payment_status, cash_received, change_amount'
      )
      .eq('id', share.order_id)
      .maybeSingle(),
    adminAny
      .from('order_items')
      .select('product_name, quantity, unit_price, subtotal')
      .eq('order_id', share.order_id),
    adminAny
      .from('store_settings')
      .select('store_name, logo_url, address, phone, whatsapp, timezone, receipt_config')
      .limit(1)
      .maybeSingle(),
  ]);

  if (!orderRow) {
    return <NotFoundView />;
  }

  const receiptCfg = (storeRow?.receipt_config ?? {}) as Partial<ReceiptConfig>;
  const customerFirstName =
    typeof orderRow.customer_name === 'string' && orderRow.customer_name.trim()
      ? orderRow.customer_name.trim().split(/\s+/)[0]
      : 'Tamu';

  const items = (
    (itemRows ?? []) as Array<{
      product_name: string;
      quantity: number;
      unit_price: number;
      subtotal: number;
    }>
  ).map((i, idx) => ({
    id: String(idx + 1),
    productId: '',
    productName: i.product_name,
    quantity: Number(i.quantity),
    unitPrice: Number(i.unit_price),
    totalPrice: Number(i.subtotal),
  }));

  const totalAmount = Number(orderRow.total ?? 0);
  const order: Order = {
    id: '',
    orderNumber: orderRow.order_number,
    customerName: receiptCfg.show_customer_name !== false ? customerFirstName : 'Tamu',
    itemsSummary: items.map((i) => `${i.quantity}x ${i.productName}`).join(', '),
    items,
    subtotal: Number(orderRow.subtotal ?? totalAmount),
    discountAmount: Number(orderRow.discount_amount ?? 0),
    taxAmount: Number(orderRow.tax_amount ?? 0),
    totalAmount,
    totalAmountFormatted: formatRupiah(totalAmount),
    paymentMethod: orderRow.payment_method_label || orderRow.payment_method || 'Tunai',
    paymentStatus: (orderRow.payment_status as Order['paymentStatus']) || 'PAID',
    productionStatus: 'COMPLETED',
    cashReceived: orderRow.cash_received != null ? Number(orderRow.cash_received) : undefined,
    changeAmount: orderRow.change_amount != null ? Number(orderRow.change_amount) : undefined,
    createdAt: orderRow.created_at,
  };

  const store: StoreSettings = {
    id: '',
    singleton_guard: true,
    store_name: storeRow?.store_name || 'Puri Donuts',
    tagline: null,
    logo_url: storeRow?.logo_url ?? null,
    address: storeRow?.address ?? null,
    phone: storeRow?.phone ?? null,
    whatsapp: storeRow?.whatsapp ?? null,
    email: null,
    website: null,
    default_tax_rate: 0,
    currency_symbol: 'Rp',
    timezone: storeRow?.timezone || 'Asia/Jakarta',
    loyalty_silver_min: 500000,
    loyalty_gold_min: 2000000,
    receipt_config: {
      show_logo: receiptCfg.show_logo ?? true,
      show_address: receiptCfg.show_address ?? true,
      show_phone: receiptCfg.show_phone ?? true,
      show_cashier_name: false,
      show_customer_name: receiptCfg.show_customer_name ?? true,
      footer_message: receiptCfg.footer_message ?? '',
      footer_note: receiptCfg.footer_note ?? '',
      paper_size: receiptCfg.paper_size ?? '58mm',
      whatsapp_include_link: receiptCfg.whatsapp_include_link ?? true,
    },
    created_at: '',
    updated_at: '',
  };

  return <PublicReceiptView order={order} store={store} />;
}
