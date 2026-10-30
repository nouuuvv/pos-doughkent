import { createClient } from '@/lib/supabase/client';
import type { Database, LoyaltyTier } from '@/types/database.types';
import type { Customer, CustomerFavoriteProduct, Order } from '@/types';
import { formatRupiah } from '@/lib/transaction-calculations';
import {
  mapDatabaseOrderToOrder,
  type OrderWithRelations,
} from '@/lib/services/orders-service';

type CustomerRow = Database['public']['Tables']['customers']['Row'];
type CustomerInsert = Database['public']['Tables']['customers']['Insert'];
type CustomerUpdate = Database['public']['Tables']['customers']['Update'];

export interface CustomerJoinedRow extends CustomerRow {
  orders?: Array<{
    id: string;
    total_amount: number;
    payment_status: string;
    created_at: string;
  }>;
}

export interface CustomerOrdersResult {
  orders: Order[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/**
 * Maps raw database row with its attached orders into frontend Customer interface.
 * Calculates cumulative statistics strictly from transactions with payment_status = 'PAID'.
 */
export function mapDatabaseCustomerToCustomer(row: CustomerJoinedRow): Customer {
  const paidOrders = (row.orders || []).filter((o) => o.payment_status === 'PAID');
  const orderCount = paidOrders.length;
  const totalSpend = paidOrders.reduce((sum, o) => sum + Number(o.total_amount), 0);
  const avgOrderValue = orderCount > 0 ? Math.round(totalSpend / orderCount) : 0;

  let lastOrderDate = 'Belum ada pesanan';
  if (paidOrders.length > 0) {
    const sorted = [...paidOrders].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    try {
      lastOrderDate = new Date(sorted[0].created_at).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      lastOrderDate = sorted[0].created_at;
    }
  }

  return {
    id: row.id,
    customerIdCode: row.customer_code ?? `CUS-${row.id.slice(0, 6).toUpperCase()}`,
    name: row.name,
    avatarUrl: undefined,
    email: row.email ?? '-',
    phoneWhatsApp: row.phone ?? '-',
    totalSpend,
    totalSpendFormatted: formatRupiah(totalSpend),
    avgOrderValue,
    avgOrderValueFormatted: orderCount > 0 ? formatRupiah(avgOrderValue) : 'Rp 0',
    lastOrderDate,
    loyaltyTier: row.loyalty_tier,
    orderCount,
    favoriteProducts: [],
    recentOrders: [],
  };
}

/**
 * Fetch all customers with their aggregated order statistics in a single optimized query.
 * Excludes walk-in (customer_id = null) and guarantees zero N+1 queries.
 */
export async function fetchCustomers(): Promise<Customer[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('customers')
    .select(
      `
      id,
      customer_code,
      name,
      phone,
      email,
      loyalty_tier,
      created_at,
      updated_at,
      orders(id, total_amount, payment_status, created_at)
    `
    )
    .order('name', { ascending: true });

  if (error) {
    console.error('Error fetching customers from Supabase:', error);
    throw new Error(error.message || 'Gagal memuat direktori pelanggan dari database');
  }

  const rawRows = (data || []) as unknown as CustomerJoinedRow[];
  return rawRows.map(mapDatabaseCustomerToCustomer);
}

/**
 * Fetch paginated purchase history for a specific registered customer.
 * Only retrieves orders linked to the customer's UUID.
 */
export async function fetchCustomerOrders(
  customerId: string,
  page: number = 1,
  pageSize: number = 5
): Promise<CustomerOrdersResult> {
  if (!customerId) {
    return { orders: [], totalCount: 0, page: 1, pageSize, totalPages: 1 };
  }

  const supabase = createClient();
  const validPage = Math.max(1, page);
  const from = (validPage - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, count, error } = await supabase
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
    `,
      { count: 'exact' }
    )
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    console.error(`Error fetching orders for customer ${customerId}:`, error);
    throw new Error(error.message || 'Gagal memuat riwayat pembelian pelanggan.');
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
  };
}

/**
 * Fetch top favorite products purchased by a specific customer.
 * Aggregates item quantities from paid transactions.
 */
export async function fetchCustomerFavoriteProducts(
  customerId: string,
  limit: number = 3
): Promise<CustomerFavoriteProduct[]> {
  if (!customerId) return [];

  const supabase = createClient();
  const { data, error } = await supabase
    .from('order_items')
    .select(
      `
      product_id,
      product_name,
      quantity,
      orders!inner(customer_id, payment_status)
    `
    )
    .eq('orders.customer_id', customerId)
    .eq('orders.payment_status', 'PAID');

  if (error) {
    console.warn(`Could not fetch favorite products for customer ${customerId}:`, error);
    return [];
  }

  // Aggregate quantities by product name
  const productCountMap = new Map<string, { id: string; name: string; count: number }>();
  for (const item of data || []) {
    const pName = item.product_name;
    const qty = Number(item.quantity) || 1;
    const existing = productCountMap.get(pName);
    if (existing) {
      existing.count += qty;
    } else {
      productCountMap.set(pName, {
        id: item.product_id || pName,
        name: pName,
        count: qty,
      });
    }
  }

  const sortedFavorites = Array.from(productCountMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((fav) => ({
      id: fav.id,
      name: fav.name,
      orderCount: fav.count,
    }));

  return sortedFavorites;
}

export async function createCustomer(payload: {
  name: string;
  phone?: string | null;
  email?: string | null;
  customer_code?: string | null;
}): Promise<Customer> {
  const supabase = createClient();
  const insertData: CustomerInsert = {
    name: payload.name.trim(),
    phone: payload.phone?.trim() || null,
    email: payload.email?.trim() || null,
    customer_code: payload.customer_code?.trim() || null,
  };

  const { data, error } = await supabase
    .from('customers')
    .insert(insertData)
    .select()
    .single();

  if (error) {
    console.error('Error creating customer in Supabase:', error);
    throw new Error(error.message || 'Gagal menambahkan pelanggan baru ke database');
  }

  return mapDatabaseCustomerToCustomer(data as unknown as CustomerJoinedRow);
}

export async function updateCustomer(
  id: string,
  payload: {
    name?: string;
    phone?: string | null;
    email?: string | null;
    customer_code?: string | null;
  }
): Promise<Customer> {
  const supabase = createClient();
  const updateData: CustomerUpdate = {};

  if (payload.name !== undefined) updateData.name = payload.name.trim();
  if (payload.phone !== undefined) updateData.phone = payload.phone?.trim() || null;
  if (payload.email !== undefined) updateData.email = payload.email?.trim() || null;
  if (payload.customer_code !== undefined) updateData.customer_code = payload.customer_code?.trim() || null;
  // loyalty_tier is read-only in frontend and managed exclusively by database automation triggers

  const { data, error } = await supabase
    .from('customers')
    .update(updateData)
    .eq('id', id)
    .select(`
      id,
      customer_code,
      name,
      phone,
      email,
      loyalty_tier,
      created_at,
      updated_at,
      orders(id, total_amount, payment_status, created_at)
    `)
    .single();

  if (error) {
    console.error('Error updating customer in Supabase:', error);
    throw new Error(error.message || 'Gagal memperbarui data pelanggan');
  }

  return mapDatabaseCustomerToCustomer(data as unknown as CustomerJoinedRow);
}

export async function deleteCustomer(id: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from('customers').delete().eq('id', id);

  if (error) {
    console.error('Error deleting customer:', error);
    throw new Error(error.message || 'Gagal menghapus data pelanggan');
  }
}
