import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, PaymentMethod } from '../../types/database.types.ts';
import { formatRupiah } from '../transaction-calculations.ts';
import { getDashboardSummary, mapSupabaseErrorToServiceError } from './dashboard-service.ts';
import { validateDateRange } from '../utils/dashboard-date.ts';
import type { DashboardDateRange } from '../../types/dashboard.ts';
import type {
  ReportServiceResult,
  PaymentMethodSummary,
  ProductReportItem,
  ReportTransactionItem,
} from '../../types/reports.ts';

export interface GetSalesReportOptions {
  supabaseClient?: SupabaseClient<Database>;
}

/**
 * Format timestamp ISO 8601 WIB menjadi tanggal & jam lokal Indonesia.
 * Contoh: "30 Okt 2026, 14:35 WIB"
 */
export function formatReportDateTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    return (
      d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
      }) +
      ', ' +
      d.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      }) +
      ' WIB'
    );
  } catch {
    return isoString;
  }
}

/**
 * Mengambil data laporan penjualan komprehensif berdasarkan rentang tanggal kalender WIB.
 *
 * Menggabungkan:
 * 1. RPC `get_dashboard_summary` untuk metrik agregat penjualan, AOV, dan tren harian.
 * 2. Analisis distribusi metode pembayaran (Tunai, QRIS, Transfer, Lainnya) hanya untuk status PAID.
 * 3. Analisis komparasi seluruh produk yang terjual (produk tertinggi vs produk terendah).
 * 4. Daftar rincian transaksi kasir dalam periode tersebut untuk audit trail.
 */
export async function getSalesReportData(
  dateRange: DashboardDateRange,
  options?: GetSalesReportOptions
): Promise<ReportServiceResult> {
  const validation = validateDateRange(dateRange.startDate, dateRange.endDate);
  if (!validation.isValid) {
    return {
      success: false,
      error: {
        code: 'INVALID_DATE_RANGE',
        message: validation.error || 'Date range is invalid.',
        userMessage: 'Rentang tanggal yang dipilih tidak valid.',
      },
    };
  }

  try {
    // 1. Tentukan client yang digunakan (Server client atau Injected Client)
    let supabase: SupabaseClient<Database>;
    if (options?.supabaseClient) {
      supabase = options.supabaseClient;
    } else {
      const { createClient } = await import('../supabase/server.ts');
      supabase = await createClient();
    }

    // 2. Ambil ringkasan dasar via service dashboard (RPC get_dashboard_summary)
    const dashboardResult = await getDashboardSummary(dateRange, { supabaseClient: supabase });
    if (!dashboardResult.success) {
      return {
        success: false,
        error: dashboardResult.error,
      };
    }

    const { summary, salesTrend, period } = dashboardResult.data;

    // 3. Eksekusi query analitik metode pembayaran, produk, dan transaksi secara paralel
    const [paymentsRes, itemsRes, ordersRes] = await Promise.all([
      // A. Query distribusi pembayaran (hanya pesanan PAID)
      supabase
        .from('payments')
        .select(`
          payment_method,
          amount,
          orders!inner (
            id,
            payment_status,
            created_at
          )
        `)
        .eq('orders.payment_status', 'PAID')
        .gte('orders.created_at', dateRange.startDate)
        .lt('orders.created_at', dateRange.endDate),

      // B. Query performa item produk (hanya pesanan PAID)
      supabase
        .from('order_items')
        .select(`
          product_id,
          product_name,
          quantity,
          subtotal,
          orders!inner (
            id,
            payment_status,
            created_at
          )
        `)
        .eq('orders.payment_status', 'PAID')
        .gte('orders.created_at', dateRange.startDate)
        .lt('orders.created_at', dateRange.endDate),

      // C. Query riwayat transaksi lengkap untuk tabel laporan
      supabase
        .from('orders')
        .select(`
          id,
          order_number,
          created_at,
          total_amount,
          payment_status,
          cashier:profiles!orders_cashier_id_fkey (
            id,
            full_name
          ),
          order_items (
            id,
            quantity
          ),
          payments (
            payment_method,
            payment_method_label
          )
        `)
        .eq('payment_status', 'PAID')
        .gte('created_at', dateRange.startDate)
        .lt('created_at', dateRange.endDate)
        .order('created_at', { ascending: false }),
    ]);

    // Tangani kemungkinan error database
    if (paymentsRes.error) {
      return {
        success: false,
        error: mapSupabaseErrorToServiceError(paymentsRes.error),
      };
    }
    if (itemsRes.error) {
      return {
        success: false,
        error: mapSupabaseErrorToServiceError(itemsRes.error),
      };
    }
    if (ordersRes.error) {
      return {
        success: false,
        error: mapSupabaseErrorToServiceError(ordersRes.error),
      };
    }

    // 4. Proses Agregasi Metode Pembayaran
    const methodCounts: Record<string, { count: number; total: number }> = {
      TUNAI: { count: 0, total: 0 },
      QRIS: { count: 0, total: 0 },
      TRANSFER: { count: 0, total: 0 },
      LAINNYA: { count: 0, total: 0 },
    };

    const paymentRows = paymentsRes.data || [];
    for (const row of paymentRows) {
      const m = (row.payment_method || 'LAINNYA') as PaymentMethod;
      const key = methodCounts[m] ? m : 'LAINNYA';
      methodCounts[key].count += 1;
      methodCounts[key].total += Number(row.amount || 0);
    }

    const totalPaidAmount = summary.totalSales > 0 ? summary.totalSales : 1;
    const paymentMethods: PaymentMethodSummary[] = [
      {
        method: 'TUNAI',
        label: 'Tunai (Cash)',
        transactionCount: methodCounts.TUNAI.count,
        totalAmount: methodCounts.TUNAI.total,
        totalAmountFormatted: formatRupiah(methodCounts.TUNAI.total),
        percentage: Math.round((methodCounts.TUNAI.total / totalPaidAmount) * 100),
      },
      {
        method: 'QRIS',
        label: 'QRIS',
        transactionCount: methodCounts.QRIS.count,
        totalAmount: methodCounts.QRIS.total,
        totalAmountFormatted: formatRupiah(methodCounts.QRIS.total),
        percentage: Math.round((methodCounts.QRIS.total / totalPaidAmount) * 100),
      },
      {
        method: 'TRANSFER',
        label: 'Transfer Bank',
        transactionCount: methodCounts.TRANSFER.count,
        totalAmount: methodCounts.TRANSFER.total,
        totalAmountFormatted: formatRupiah(methodCounts.TRANSFER.total),
        percentage: Math.round((methodCounts.TRANSFER.total / totalPaidAmount) * 100),
      },
      {
        method: 'LAINNYA',
        label: 'Lainnya',
        transactionCount: methodCounts.LAINNYA.count,
        totalAmount: methodCounts.LAINNYA.total,
        totalAmountFormatted: formatRupiah(methodCounts.LAINNYA.total),
        percentage: Math.round((methodCounts.LAINNYA.total / totalPaidAmount) * 100),
      },
    ];

    // 5. Proses Agregasi Performa Produk
    const productMap = new Map<
      string,
      {
        productId: string | null;
        productName: string;
        category: string;
        imageUrl: string | null;
        totalQty: number;
        totalRevenue: number;
      }
    >();

    const itemRows = itemsRes.data || [];
    for (const item of itemRows) {
      const pName = item.product_name;
      const existing = productMap.get(pName);
      const qty = Number(item.quantity || 0);
      const rev = Number(item.subtotal || 0);

      if (existing) {
        existing.totalQty += qty;
        existing.totalRevenue += rev;
      } else {
        productMap.set(pName, {
          productId: item.product_id || null,
          productName: pName,
          category: 'Donat & Minuman',
          imageUrl: null,
          totalQty: qty,
          totalRevenue: rev,
        });
      }
    }

    const sortedProducts: ProductReportItem[] = Array.from(productMap.values())
      .sort((a, b) => b.totalRevenue - a.totalRevenue)
      .map((p) => ({
        ...p,
        totalRevenueFormatted: formatRupiah(p.totalRevenue),
        percentageOfTotal:
          summary.totalSales > 0 ? Math.round((p.totalRevenue / summary.totalSales) * 100) : 0,
      }));

    const bestSellingProduct = sortedProducts.length > 0 ? sortedProducts[0] : null;
    const lowestSellingProduct =
      sortedProducts.length > 0 ? sortedProducts[sortedProducts.length - 1] : null;

    // 6. Proses Pemetaan Riwayat Transaksi Laporan
    const orderRows = ordersRes.data || [];
    const transactions: ReportTransactionItem[] = orderRows.map((o) => {
      const totalAmount = Number(o.total_amount || 0);
      const itemCount = (o.order_items || []).reduce(
        (sum, it) => sum + Number(it.quantity || 0),
        0
      );

      const latestPayment = (o.payments || [])[0];
      const paymentMethod =
        latestPayment?.payment_method_label || latestPayment?.payment_method || 'Tunai';

      return {
        id: o.id,
        orderNumber: o.order_number,
        createdAt: o.created_at,
        createdAtFormatted: formatReportDateTime(o.created_at),
        cashierName: o.cashier?.full_name || 'Kasir Puri',
        itemCount,
        totalAmount,
        totalAmountFormatted: formatRupiah(totalAmount),
        paymentMethod,
        paymentStatus: o.payment_status as 'PAID' | 'UNPAID',
      };
    });

    return {
      success: true,
      data: {
        period,
        dateRange,
        summary,
        salesTrend,
        paymentMethods,
        products: sortedProducts,
        bestSellingProduct,
        lowestSellingProduct,
        transactions,
        totalTransactionsCount: transactions.length,
      },
    };
  } catch (err) {
    return {
      success: false,
      error: {
        code: 'REPORT_SERVICE_ERROR',
        message: err instanceof Error ? err.message : 'Unknown report processing error',
        userMessage: 'Gagal memproses data laporan penjualan dari server.',
      },
    };
  }
}
