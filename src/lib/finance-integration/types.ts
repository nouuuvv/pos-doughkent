/**
 * Types & Data Contracts untuk Finance Revenue Integration (POS -> Finance)
 * Mengacu pada Kontrak Integrasi v1.2.0 (docs/finance-revenue-api-contract.md)
 */

export type FinancePaymentMethod =
  | 'ALL'
  | 'TUNAI'
  | 'QRIS'
  | 'TRANSFER'
  | 'LAINNYA'
  | 'SPLIT';

export type FinanceApiErrorCode =
  | 'INVALID_PARAMETER'
  | 'INVALID_CURSOR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'RATE_LIMIT_EXCEEDED'
  | 'INTERNAL_SERVER_ERROR';

export interface FinanceCursorPayload {
  t: string; // ISO 8601 created_at dengan presisi mikrodetik
  id: string; // UUID orders.id
}

export interface FinanceRevenueItem {
  item_id: string;
  product_id: string | null;
  product_name: string;
  unit_price: number;
  quantity: number;
  subtotal: number;
}

export interface FinanceRevenueCashier {
  id: string;
  name: string;
}

export interface FinanceRevenueFinancials {
  currency: 'IDR';
  gross_sales: number;
  discount_type: 'PERCENT' | 'FIXED' | null;
  discount_value: number;
  discount: number;
  net_sales: number;
  tax_rate: number;
  tax: number;
  total_paid: number;
}

export interface FinanceRevenuePayment {
  payment_id: string | null;
  method: string;
  label: string;
  amount: number;
  cash_received: number | null;
  change_amount: number | null;
}

export interface FinanceRevenueOrder {
  source_order_id: string;
  order_number: string;
  payment_status: 'PAID';
  created_at: string;
  paid_at: string;
  customer_id: string | null;
  cashier: FinanceRevenueCashier;
  financials: FinanceRevenueFinancials;
  payment: FinanceRevenuePayment;
  items: FinanceRevenueItem[];
}

export interface FinanceRevenueSummary {
  record_count: number;
  total_gross_sales: number;
  total_discount: number;
  total_net_sales: number;
  total_tax: number;
  total_paid: number;
}

export interface FinanceRevenuePagination {
  limit: number;
  has_more: boolean;
  next_cursor: string | null;
}

export interface FinanceRevenueResponse {
  source_system: 'pos-puri-donuts';
  version: '1.2';
  generated_at: string;
  period: {
    from: string;
    to: string;
    timezone: 'Asia/Jakarta';
  };
  summary: FinanceRevenueSummary;
  data: FinanceRevenueOrder[];
  pagination: FinanceRevenuePagination;
}

export interface FinanceErrorResponse {
  error: {
    code: FinanceApiErrorCode;
    message: string;
    timestamp: string;
  };
}

export interface ValidatedFinanceQueryParams {
  from: string;
  to: string;
  limit: number;
  cursor: FinanceCursorPayload | null;
  payment_method: FinancePaymentMethod;
  isEmptyRange: boolean;
}
