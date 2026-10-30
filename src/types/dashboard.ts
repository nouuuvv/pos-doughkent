import type { DashboardDateRange, DashboardPeriod } from '@/lib/utils/dashboard-date';

export type { DashboardDateRange, DashboardPeriod };

/**
 * Kontrak output data mentah dari RPC PostgreSQL `public.get_dashboard_summary`.
 * Mengikuti struktur JSON SQL aktual (snake_case).
 */
export interface RawDashboardPeriod {
  start_date: string;
  end_date: string;
  timezone?: string;
}

export interface RawDashboardSummaryMetrics {
  total_sales: number;
  order_count: number;
  avg_order_value: number;
  total_items_sold: number;
  previous_total_sales: number;
  previous_order_count: number;
  previous_total_items_sold: number;
}

export interface RawSalesTrendItem {
  date: string;
  sales: number;
  orders: number;
}

export interface RawTopProductItem {
  product_id: string | null;
  product_name: string;
  category: string;
  image_url: string | null;
  total_qty: number;
  total_revenue: number;
}

export interface RawDashboardSummaryResponse {
  period: RawDashboardPeriod;
  summary: RawDashboardSummaryMetrics;
  sales_trend: RawSalesTrendItem[];
  top_products: RawTopProductItem[];
}

/**
 * Model Domain Dashboard Summary yang dinormalisasi untuk aplikasi Next.js (camelCase).
 * Menghilangkan seluruh asumsi lama (paymentMethods, paidOrdersCount, unpaidOrdersCount, diskon, pajak)
 * dan secara presisi merefleksikan output RPC aktual.
 */
export interface DashboardPeriodInfo {
  startDate: string;
  endDate: string;
  timezone: string;
}

export interface DashboardSummaryMetrics {
  totalSales: number;
  totalSalesFormatted: string;
  orderCount: number;
  avgOrderValue: number;
  avgOrderValueFormatted: string;
  totalItemsSold: number;
  previousTotalSales: number;
  previousTotalSalesFormatted: string;
  previousOrderCount: number;
  previousTotalItemsSold: number;
  salesGrowthPercentage: number | null;
  orderGrowthPercentage: number | null;
}

export interface SalesTrendPoint {
  date: string;
  sales: number;
  salesFormatted: string;
  orders: number;
}

export interface DashboardTopProduct {
  productId: string | null;
  productName: string;
  category: string;
  imageUrl: string | null;
  totalQty: number;
  totalRevenue: number;
  totalRevenueFormatted: string;
}

export interface DashboardSummary {
  period: DashboardPeriodInfo;
  summary: DashboardSummaryMetrics;
  salesTrend: SalesTrendPoint[];
  topProducts: DashboardTopProduct[];
}

/**
 * Tipe error yang aman untuk pengguna akhir.
 * Mencegah kebocoran struktur tabel atau kueri SQL internal.
 */
export interface DashboardServiceError {
  code: string;
  message: string;
  userMessage: string;
  details?: string;
  status?: number;
}

/**
 * Tipe hasil kembalian standar service dashboard (Result pattern).
 */
export type DashboardServiceResult<T = DashboardSummary> =
  | {
      success: true;
      data: T;
      error?: never;
    }
  | {
      success: false;
      data?: never;
      error: DashboardServiceError;
    };
