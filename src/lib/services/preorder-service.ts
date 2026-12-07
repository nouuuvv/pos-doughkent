'use client';

import { createClient } from '@/lib/supabase/client';
import { formatRupiah } from '@/lib/transaction-calculations';
import type { FulfillmentStatus, HandoverType, Order, OrderItem, PaymentStatus } from '@/types';

export interface CreatePreorderInput {
  idempotencyKey: string;
  customerId: string;
  items: Array<{ product_id: string; quantity: number }>;
  handoverType: HandoverType;
  scheduledAt: string;
  address?: string | null;
  mapUrl?: string | null;
  deliveryNote?: string | null;
  deliveryFee: number;
  discountType?: 'PERCENT' | 'FIXED';
  discountValue?: number;
  taxRate?: number;
  notes?: string | null;
  saveAddress?: boolean;
}

export interface CreatePreorderResult {
  order: Order;
  replayed: boolean;
  warnings: string[];
}

interface RawOrderRow {
  id: string;
  order_number: string;
  customer_id?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  cashier_id?: string | null;
  subtotal?: number | null;
  discount_type?: 'PERCENT' | 'FIXED' | null;
  discount_value?: number | null;
  discount_amount?: number | null;
  tax_rate?: number | null;
  tax_amount?: number | null;
  total_amount: number;
  payment_status: PaymentStatus;
  notes?: string | null;
  created_at: string;
  fulfillment_type?: 'LANGSUNG' | 'PREORDER' | null;
  handover_type?: HandoverType | null;
  scheduled_at?: string | null;
  delivery_address?: string | null;
  delivery_map_url?: string | null;
  delivery_note?: string | null;
  fulfillment_status?: FulfillmentStatus | null;
  order_items?: Array<{
    id: string;
    product_id: string | null;
    product_name: string;
    quantity: number;
    unit_price: number;
    subtotal: number;
    item_type?: 'PRODUCT' | 'DELIVERY_FEE' | null;
  }>;
  payments?: Array<{
    payment_method: string;
    payment_method_label?: string | null;
    payment_method_description?: string | null;
    amount: number;
    cash_received?: number | null;
    change_amount?: number | null;
    paid_at?: string | null;
  }>;
}

export function mapRawOrderToOrder(row: RawOrderRow): Order {
  const items: OrderItem[] = (row.order_items ?? []).map((it) => ({
    id: it.id,
    productId: it.product_id ?? '',
    productName: it.product_name,
    quantity: it.quantity,
    unitPrice: Number(it.unit_price),
    totalPrice: Number(it.subtotal),
    itemType: it.item_type ?? 'PRODUCT',
  }));
  const productItems = items.filter((it) => it.itemType !== 'DELIVERY_FEE');
  const itemsSummary =
    productItems.map((it) => `${it.productName} x${it.quantity}`).join(', ') || '-';
  const payment = row.payments?.[0];

  return {
    id: row.id,
    orderNumber: row.order_number,
    customerId: row.customer_id ?? undefined,
    customerName: row.customer_name || 'Pelanggan Umum',
    customerPhone: row.customer_phone ?? undefined,
    cashierId: row.cashier_id ?? undefined,
    items,
    itemsSummary,
    subtotal: row.subtotal != null ? Number(row.subtotal) : undefined,
    discountType: row.discount_type ?? undefined,
    discountValue: row.discount_value != null ? Number(row.discount_value) : undefined,
    discountAmount: row.discount_amount != null ? Number(row.discount_amount) : undefined,
    taxRate: row.tax_rate != null ? Number(row.tax_rate) : undefined,
    taxAmount: row.tax_amount != null ? Number(row.tax_amount) : undefined,
    totalAmount: Number(row.total_amount),
    totalAmountFormatted: formatRupiah(Number(row.total_amount)),
    paymentStatus: row.payment_status,
    paymentMethod: payment?.payment_method_label || payment?.payment_method,
    paymentMethodDescription: payment?.payment_method_description ?? undefined,
    paymentAmount: payment ? Number(payment.amount) : undefined,
    cashReceived: payment?.cash_received != null ? Number(payment.cash_received) : undefined,
    changeAmount: payment?.change_amount != null ? Number(payment.change_amount) : undefined,
    paidAt: payment?.paid_at ?? undefined,
    notes: row.notes ?? undefined,
    createdAt: row.created_at,
    fulfillmentType: row.fulfillment_type ?? 'LANGSUNG',
    handoverType: row.handover_type ?? null,
    scheduledAt: row.scheduled_at ?? null,
    deliveryAddress: row.delivery_address ?? null,
    deliveryMapUrl: row.delivery_map_url ?? null,
    deliveryNote: row.delivery_note ?? null,
    fulfillmentStatus: row.fulfillment_status ?? 'SELESAI',
  };
}

export async function createPreorderRpc(input: CreatePreorderInput): Promise<CreatePreorderResult> {
  const supabase = createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)('create_preorder', {
    p_idempotency_key: input.idempotencyKey,
    p_customer_id: input.customerId,
    p_items: input.items,
    p_handover_type: input.handoverType,
    p_scheduled_at: input.scheduledAt,
    p_address: input.address ?? null,
    p_map_url: input.mapUrl ?? null,
    p_delivery_note: input.deliveryNote ?? null,
    p_delivery_fee: input.deliveryFee,
    p_discount_type: input.discountType ?? 'FIXED',
    p_discount_value: input.discountValue ?? 0,
    p_tax_rate: input.taxRate ?? 0,
    p_notes: input.notes ?? null,
    p_save_address: input.saveAddress ?? true,
  });

  if (error) {
    throw new Error(error.message || 'Gagal menyimpan pre-order.');
  }

  const res = data as { order: RawOrderRow; replayed?: boolean; warnings?: string[] };
  const orderId = res.order.id;

  const { data: fullOrder } = await supabase
    .from('orders')
    .select('*, order_items(*), payments(*)')
    .eq('id', orderId)
    .single();

  return {
    order: mapRawOrderToOrder((fullOrder as unknown as RawOrderRow) ?? res.order),
    replayed: Boolean(res.replayed),
    warnings: Array.isArray(res.warnings) ? res.warnings : [],
  };
}

export async function setFulfillmentStatusRpc(
  orderId: string,
  newStatus: FulfillmentStatus,
  allowUnpaid = false
): Promise<void> {
  const supabase = createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase.rpc as any)('set_fulfillment_status', {
    p_order_id: orderId,
    p_new_status: newStatus,
    p_allow_unpaid: allowUnpaid,
  });
  if (error) throw new Error(error.message || 'Gagal memperbarui status pesanan.');
}

export async function settleOrderRpc(params: {
  orderId: string;
  idempotencyKey: string;
  method: string;
  cashReceived?: number | null;
  markDone?: boolean;
}): Promise<Order> {
  const supabase = createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase.rpc as any)('settle_order', {
    p_order_id: params.orderId,
    p_idempotency_key: params.idempotencyKey,
    p_method: params.method,
    p_cash_received: params.cashReceived ?? null,
    p_mark_done: params.markDone ?? true,
  });
  if (error) throw new Error(error.message || 'Gagal memproses pembayaran.');

  const { data: fullOrder, error: fetchErr } = await supabase
    .from('orders')
    .select('*, order_items(*), payments(*)')
    .eq('id', params.orderId)
    .single();
  if (fetchErr || !fullOrder) throw new Error('Pembayaran tersimpan, gagal memuat detail.');
  return mapRawOrderToOrder(fullOrder as unknown as RawOrderRow);
}

export async function cancelPreorderRpc(
  orderId: string,
  reason: string,
  note?: string
): Promise<void> {
  const supabase = createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase.rpc as any)('cancel_preorder', {
    p_order_id: orderId,
    p_reason: reason,
    p_note: note ?? null,
  });
  if (error) throw new Error(error.message || 'Gagal membatalkan pesanan.');
}
