import { createClient } from '@/lib/supabase/client';
import type { Database, PaymentStatus, PaymentMethod } from '@/types/database.types';
import type { Order, OrderItem } from '@/types';
import { formatRupiah } from '@/lib/transaction-calculations';
import {
  mapReceiptJsonToOrder,
  type ReceiptJsonResponse,
} from '@/lib/services/checkout-service';

export interface FetchOrdersOptions {
  page?: number;
  pageSize?: number;
  paymentStatus?: 'ALL' | 'PAID' | 'UNPAID';
  paymentMethod?: string;
  searchQuery?: string;
  dateFilter?: 'ALL' | 'TODAY';
}

export interface TabCounts {
  ALL: number;
  PAID: number;
  UNPAID: number;
}

export interface FetchOrdersResult {
  orders: Order[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  counts: TabCounts;
}

export type OrderWithRelations = Database['public']['Tables']['orders']['Row'] & {
  cashier?: {
    id: string;
    full_name: string;
    role: string;
  } | null;
  order_items: Database['public']['Tables']['order_items']['Row'][];
  payments: Database['public']['Tables']['payments']['Row'][];
};

/**
 * Maps raw database row with relations into frontend Order model.
 * Preserves exact snapshots of unit_price and totals recorded at transaction time.
 */
export function mapDatabaseOrderToOrder(row: OrderWithRelations): Order {
  // Line items using official snapshotted prices
  const items: OrderItem[] = (row.order_items || []).map((it) => ({
    id: it.id,
    productId: it.product_id || '',
    productName: it.product_name,
    quantity: it.quantity,
    unitPrice: Number(it.unit_price),
    totalPrice: Number(it.subtotal),
  }));

  const itemsSummary =
    items.length > 0
      ? items.map((i) => `${i.quantity}x ${i.productName}`).join(', ')
      : 'Tidak ada item';

  // Latest payment information from snapshotted payments table
  const paymentsList = row.payments || [];
  const latestPayment = paymentsList.length > 0 ? paymentsList[paymentsList.length - 1] : null;

  const paymentMethodLabel =
    latestPayment?.payment_method_label ||
    latestPayment?.payment_method ||
    (row.payment_status === 'PAID' ? 'Tunai' : 'Belum Ditentukan');

  const subtotal = Number(row.subtotal);
  const discountAmount = Number(row.discount_amount);
  const taxAmount = Number(row.tax_amount);
  const totalAmount = Number(row.total_amount);

  return {
    id: row.id,
    orderNumber: row.order_number,
    customerName: row.customer_name || 'Pelanggan Umum',
    customerId: row.customer_id || undefined,
    customerPhone: row.customer_phone || undefined,
    customerEmail: undefined,
    cashierName: row.cashier?.full_name || undefined,
    cashierId: row.cashier?.id || undefined,
    itemsSummary,
    items,
    subtotal,
    subtotalFormatted: formatRupiah(subtotal),
    discountType: row.discount_type,
    discountValue: Number(row.discount_value),
    discountAmount,
    discountAmountFormatted: formatRupiah(discountAmount),
    taxRate: Number(row.tax_rate),
    taxAmount,
    taxAmountFormatted: formatRupiah(taxAmount),
    totalAmount,
    totalAmountFormatted: formatRupiah(totalAmount),
    paymentStatus: row.payment_status as PaymentStatus,
    paymentMethod: paymentMethodLabel,
    paymentMethodDescription: latestPayment?.payment_method_description || undefined,
    paymentAmount: latestPayment?.amount != null ? Number(latestPayment.amount) : totalAmount,
    paymentAmountFormatted: formatRupiah(
      latestPayment?.amount != null ? Number(latestPayment.amount) : totalAmount
    ),
    cashReceived:
      latestPayment?.cash_received != null ? Number(latestPayment.cash_received) : undefined,
    cashReceivedFormatted:
      latestPayment?.cash_received != null
        ? formatRupiah(Number(latestPayment.cash_received))
        : undefined,
    changeAmount:
      latestPayment?.change_amount != null ? Number(latestPayment.change_amount) : undefined,
    changeAmountFormatted:
      latestPayment?.change_amount != null
        ? formatRupiah(Number(latestPayment.change_amount))
        : undefined,
    paidAt: latestPayment?.paid_at || undefined,
    notes: row.notes || undefined,
    createdAt: row.created_at,
    pickupDate: 'Hari ini',
    pickupTime: 'Langsung di Tempat',
  };
}

/**
 * Fetch tab counts across the orders table.
 */
export async function fetchOrderTabCounts(): Promise<TabCounts> {
  const supabase = createClient();
  try {
    const [allRes, paidRes, unpaidRes] = await Promise.all([
      supabase.from('orders').select('*', { count: 'exact', head: true }),
      supabase
        .from('orders')
        .select('*', { count: 'exact', head: true })
        .eq('payment_status', 'PAID'),
      supabase
        .from('orders')
        .select('*', { count: 'exact', head: true })
        .eq('payment_status', 'UNPAID'),
    ]);

    return {
      ALL: allRes.count ?? 0,
      PAID: paidRes.count ?? 0,
      UNPAID: unpaidRes.count ?? 0,
    };
  } catch (err) {
    console.warn('Could not fetch exact tab counts:', err);
    return { ALL: 0, PAID: 0, UNPAID: 0 };
  }
}

/**
 * Fetch orders list from Supabase with pagination, sorting, search, and filtering.
 */
export async function fetchOrders(options: FetchOrdersOptions = {}): Promise<FetchOrdersResult> {
  const {
    page = 1,
    pageSize = 10,
    paymentStatus = 'ALL',
    paymentMethod = 'ALL',
    searchQuery = '',
    dateFilter = 'ALL',
  } = options;

  const supabase = createClient();

  // Determine whether to use inner join for payments filter
  const isMethodFilterActive = Boolean(paymentMethod && paymentMethod !== 'ALL');
  const paymentsJoin = isMethodFilterActive
    ? 'payments!inner(id, cashier_id, payment_method, payment_method_label, payment_method_description, amount, cash_received, change_amount, paid_at, created_at)'
    : 'payments(id, cashier_id, payment_method, payment_method_label, payment_method_description, amount, cash_received, change_amount, paid_at, created_at)';

  let query = supabase
    .from('orders')
    .select(
      `
      id,
      order_number,
      idempotency_key,
      cashier_id,
      customer_id,
      customer_name,
      customer_phone,
      subtotal,
      discount_type,
      discount_value,
      discount_amount,
      tax_rate,
      tax_amount,
      total_amount,
      payment_status,
      notes,
      created_at,
      updated_at,
      cashier:profiles!orders_cashier_id_fkey(id, full_name, role),
      order_items(id, product_id, product_name, unit_price, quantity, subtotal, created_at),
      ${paymentsJoin}
    `,
      { count: 'exact' }
    );

  // 1. Payment Status Tab Filter
  if (paymentStatus === 'PAID') {
    query = query.eq('payment_status', 'PAID');
  } else if (paymentStatus === 'UNPAID') {
    query = query.eq('payment_status', 'UNPAID');
  }

  // 2. Date Filter (TODAY)
  if (dateFilter === 'TODAY') {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    query = query.gte('created_at', today.toISOString());
  }

  // 3. Search Query (order_number, customer_name, customer_phone)
  const trimmedSearch = searchQuery.trim();
  if (trimmedSearch) {
    const sanitized = trimmedSearch.replace(/[%_,]/g, '');
    if (sanitized) {
      query = query.or(
        `order_number.ilike.%${sanitized}%,customer_name.ilike.%${sanitized}%,customer_phone.ilike.%${sanitized}%`
      );
    }
  }

  // 4. Payment Method Filter
  if (isMethodFilterActive) {
    const lowerMethod = (paymentMethod || '').toLowerCase();
    if (lowerMethod === 'tunai') {
      query = query.eq('payments.payment_method', 'TUNAI' as PaymentMethod);
    } else if (lowerMethod === 'qris') {
      query = query.eq('payments.payment_method', 'QRIS' as PaymentMethod);
    } else if (lowerMethod.includes('transfer')) {
      query = query.eq('payments.payment_method', 'TRANSFER' as PaymentMethod);
    } else if (lowerMethod === 'lainnya') {
      query = query.eq('payments.payment_method', 'LAINNYA' as PaymentMethod);
    } else {
      query = query.ilike('payments.payment_method_label', `%${paymentMethod}%`);
    }
  }

  // 5. Order latest first
  query = query.order('created_at', { ascending: false });

  // 6. Pagination Range
  const validPage = Math.max(1, page);
  const from = (validPage - 1) * pageSize;
  const to = from + pageSize - 1;
  query = query.range(from, to);

  // Run main query and counts query concurrently
  const [queryResult, tabCounts] = await Promise.all([query, fetchOrderTabCounts()]);

  const { data, count, error } = queryResult;

  if (error) {
    console.error('Error fetching orders from Supabase:', error);
    throw new Error(error.message || 'Gagal memuat riwayat transaksi dari database');
  }

  const rawRows = (data || []) as unknown as OrderWithRelations[];
  const orders = rawRows.map(mapDatabaseOrderToOrder);

  const totalCount = count ?? orders.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return {
    orders,
    totalCount,
    page: validPage,
    pageSize,
    totalPages,
    counts: tabCounts,
  };
}

/**
 * Fetch a single order by ID with all item and payment relations.
 */
export async function fetchOrderById(orderId: string): Promise<Order | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('orders')
    .select(
      `
      id,
      order_number,
      idempotency_key,
      cashier_id,
      customer_id,
      customer_name,
      customer_phone,
      subtotal,
      discount_type,
      discount_value,
      discount_amount,
      tax_rate,
      tax_amount,
      total_amount,
      payment_status,
      notes,
      created_at,
      updated_at,
      cashier:profiles!orders_cashier_id_fkey(id, full_name, role),
      order_items(id, product_id, product_name, unit_price, quantity, subtotal, created_at),
      payments(id, cashier_id, payment_method, payment_method_label, payment_method_description, amount, cash_received, change_amount, paid_at, created_at)
    `
    )
    .eq('id', orderId)
    .single();

  if (error) {
    console.error(`Error fetching order ${orderId}:`, error);
    return null;
  }

  return mapDatabaseOrderToOrder(data as unknown as OrderWithRelations);
}

/**
 * Fetch official order receipt JSON from Supabase RPC get_order_receipt_json.
 * Falls back to fetchOrderById if RPC encounters permission or network issues.
 */
export async function fetchOrderReceipt(orderId: string): Promise<Order | null> {
  const supabase = createClient();
  try {
    const { data, error } = await supabase.rpc('get_order_receipt_json', {
      p_order_id: orderId,
    });

    if (error) {
      console.warn(`RPC get_order_receipt_json returned error for ${orderId}, falling back to table query:`, error.message);
      return fetchOrderById(orderId);
    }

    if (!data) {
      return fetchOrderById(orderId);
    }

    return mapReceiptJsonToOrder(data as unknown as ReceiptJsonResponse);
  } catch (err) {
    console.warn(`Exception calling get_order_receipt_json for ${orderId}:`, err);
    return fetchOrderById(orderId);
  }
}
