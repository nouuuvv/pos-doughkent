import type {
  DashboardDateRange,
  DashboardPeriodInfo,
  DashboardSummaryMetrics,
  SalesTrendPoint,
  DashboardServiceError,
} from './dashboard';

export interface PaymentMethodSummary {
  method: 'TUNAI' | 'QRIS' | 'TRANSFER' | 'LAINNYA';
  label: string;
  transactionCount: number;
  totalAmount: number;
  totalAmountFormatted: string;
  percentage: number;
}

export interface ProductReportItem {
  productId: string | null;
  productName: string;
  category: string;
  imageUrl: string | null;
  totalQty: number;
  totalRevenue: number;
  totalRevenueFormatted: string;
  percentageOfTotal: number;
}

export interface ReportTransactionItem {
  id: string;
  orderNumber: string;
  createdAt: string;
  createdAtFormatted: string;
  cashierName: string;
  itemCount: number;
  totalAmount: number;
  totalAmountFormatted: string;
  paymentMethod: string;
  paymentStatus: 'PAID' | 'UNPAID';
}

export type SalesChartAggregation = 'daily' | 'weekly' | 'monthly';

export interface AggregatedSalesTrendPoint {
  key: string;
  label: string;
  sales: number;
  salesFormatted: string;
  orders: number;
}

export interface SalesReportData {
  period: DashboardPeriodInfo;
  dateRange: DashboardDateRange;
  summary: DashboardSummaryMetrics;
  salesTrend: SalesTrendPoint[];
  paymentMethods: PaymentMethodSummary[];
  products: ProductReportItem[];
  bestSellingProduct: ProductReportItem | null;
  lowestSellingProduct: ProductReportItem | null;
  transactions: ReportTransactionItem[];
  totalTransactionsCount: number;
}

export type ReportServiceResult =
  | {
      success: true;
      data: SalesReportData;
      error?: never;
    }
  | {
      success: false;
      data?: never;
      error: DashboardServiceError;
    };

