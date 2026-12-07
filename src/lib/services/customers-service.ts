import { createClient } from '@/lib/supabase/client';
import type { Database } from '@/types/database.types';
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
  let lastOrderAt: string | null = null;
  if (paidOrders.length > 0) {
    const sorted = [...paidOrders].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    lastOrderAt = sorted[0].created_at;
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
    lastOrderAt,
    createdAt: row.created_at,
    notes: (row as CustomerJoinedRow & { notes?: string | null }).notes ?? null,
    loyaltyTier: row.loyalty_tier,
    orderCount,
    favoriteProducts: [],
    recentOrders: [],
  };
}

/**
 * Fetch all customers with their global aggregated order statistics from customer_order_stats.
 * No join to orders — identical for owner, manager, and cashier.
 */
export async function fetchCustomers(): Promise<Customer[]> {
  const supabase = createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('customer_order_stats')
    .select(
      'customer_id, customer_code, customer_name, customer_phone, customer_email, loyalty_tier, registered_at, total_orders, total_spend, avg_order_value, last_order_date, notes'
    )
    .order('customer_name', { ascending: true });

  if (error) {
    console.error('Error fetching customers from Supabase:', error);
    throw new Error(error.message || 'Gagal memuat direktori pelanggan dari database');
  }

  const rows = (data ?? []) as Array<{
    customer_id: string;
    customer_code: string | null;
    customer_name: string;
    customer_phone: string | null;
    customer_email: string | null;
    loyalty_tier: Database['public']['Tables']['customers']['Row']['loyalty_tier'];
    registered_at: string;
    total_orders: number;
    total_spend: number;
    avg_order_value: number;
    last_order_date: string | null;
    notes: string | null;
  }>;

  return rows.map((row) => {
    const totalSpend = Number(row.total_spend ?? 0);
    const orderCount = Number(row.total_orders ?? 0);
    const avgOrderValue = Number(row.avg_order_value ?? 0);
    let lastOrderDate = 'Belum ada pesanan';
    if (row.last_order_date) {
      try {
        lastOrderDate = new Date(row.last_order_date).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
      } catch {
        lastOrderDate = row.last_order_date;
      }
    }

    return {
      id: row.customer_id,
      customerIdCode: row.customer_code ?? `CUS-${row.customer_id.slice(0, 6).toUpperCase()}`,
      name: row.customer_name,
      avatarUrl: undefined,
      email: row.customer_email ?? '-',
      phoneWhatsApp: row.customer_phone ?? '-',
      totalSpend,
      totalSpendFormatted: formatRupiah(totalSpend),
      avgOrderValue,
      avgOrderValueFormatted: orderCount > 0 ? formatRupiah(avgOrderValue) : 'Rp 0',
      lastOrderDate,
      lastOrderAt: row.last_order_date,
      createdAt: row.registered_at,
      notes: row.notes ?? null,
      loyaltyTier: row.loyalty_tier,
      orderCount,
      favoriteProducts: [],
      recentOrders: [],
    };
  });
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
 * Fetch top favorite products purchased by a specific customer across all cashiers.
 * Uses SECURITY DEFINER RPC customer_top_products (guarded by menu.customers permission).
 */
export async function fetchCustomerFavoriteProducts(
  customerId: string,
  limit: number = 3
): Promise<CustomerFavoriteProduct[]> {
  if (!customerId) return [];

  const supabase = createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).rpc('customer_top_products', {
    p_customer_id: customerId,
    p_limit: limit,
  });

  if (error) {
    console.warn(`Could not fetch favorite products for customer ${customerId}:`, error);
    return [];
  }

  return ((data ?? []) as Array<{ product_id: string | null; product_name: string; total_quantity: number }>).map(
    (row, idx) => ({
      id: row.product_id || `fav-${idx}`,
      name: row.product_name,
      orderCount: Number(row.total_quantity ?? 0),
    })
  );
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
      notes,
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

/**
 * Update customer notes (max 300 chars). Uses authenticated client so column-level grants apply.
 */
export async function updateCustomerNotes(customerId: string, notes: string | null): Promise<void> {
  const supabase = createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('customers')
    .update({ notes: notes?.trim() || null })
    .eq('id', customerId);

  if (error) {
    throw new Error(error.message || 'Gagal menyimpan catatan pelanggan.');
  }
}
