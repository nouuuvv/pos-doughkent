import { createClient } from '@/lib/supabase/client';
import type { Order, PaymentStatus } from '@/types';
import type { Json } from '@/types/database.types';
import { formatRupiah } from '@/lib/transaction-calculations';

export interface CheckoutItemPayload {
  product_id: string;
  quantity: number;
}

export interface CreateCheckoutPayload {
  idempotencyKey: string;
  customerId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  items: CheckoutItemPayload[];
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  taxRate: number;
  paymentMethod: 'TUNAI' | 'QRIS' | 'TRANSFER' | 'LAINNYA';
  paymentMethodLabel: string;
  paymentMethodDescription?: string | null;
  cashReceived?: number | null;
  notes?: string | null;
}

export interface ReceiptItemJson {
  id: string;
  product_id: string;
  product_name: string;
  unit_price: number;
  quantity: number;
  subtotal: number;
}

export interface ReceiptJsonResponse {
  id: string;
  order_number: string;
  idempotency_key: string;
  request_fingerprint: string;
  created_at: string;
  payment_status: PaymentStatus;
  notes: string | null;
  customer: {
    id: string | null;
    name: string;
    phone: string | null;
  };
  cashier: {
    id: string;
    name: string;
  };
  financial: {
    subtotal: number;
    discount_type: 'PERCENT' | 'FIXED';
    discount_value: number;
    discount_amount: number;
    tax_rate: number;
    tax_amount: number;
    total_amount: number;
  };
  items: ReceiptItemJson[];
  payment: {
    id: string;
    method: 'TUNAI' | 'QRIS' | 'TRANSFER' | 'LAINNYA';
    method_label: string;
    method_description: string | null;
    amount: number;
    cash_received: number | null;
    change_amount: number | null;
    paid_at: string;
  } | null;
}

export class CheckoutError extends Error {
  isNetworkError: boolean;
  code?: string;
  details?: string;
  hint?: string;
  rawMessage?: string;
  originalError?: unknown;

  constructor(
    message: string,
    isNetworkError: boolean = false,
    originalError?: unknown,
    code?: string,
    details?: string,
    hint?: string,
    rawMessage?: string
  ) {
    super(message);
    this.name = 'CheckoutError';
    this.isNetworkError = isNetworkError;
    this.originalError = originalError;
    this.code = code;
    this.details = details;
    this.hint = hint;
    this.rawMessage = rawMessage;
  }
}

/**
 * Generate unique idempotency key for new checkout transactions.
 * Length ~30 chars, well below database limit of 120 chars.
 */
export function generateIdempotencyKey(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 10);
  return `puri_pos_${timestamp}_${random}`;
}

export interface TranslatedCheckoutError {
  message: string;
  isNetwork: boolean;
  code?: string;
  details?: string;
  hint?: string;
  rawMessage?: string;
}

/**
 * Translate database / network error messages to user-friendly Indonesian
 * while preserving original code and details for transparent debugging.
 */
function translateCheckoutError(error: unknown): TranslatedCheckoutError {
  if (!error || typeof error !== 'object') {
    return {
      message: 'Terjadi kesalahan sistem saat memproses transaksi.',
      isNetwork: false,
    };
  }

  const errObj = error as { message?: string; code?: string; details?: string; hint?: string };
  const rawMsg = errObj.message || '';
  const code = errObj.code;
  const details = errObj.details;
  const hint = errObj.hint;

  // Development console output: display error code & details without sensitive tokens/cookies
  if (process.env.NODE_ENV !== 'production') {
    console.error(
      `[Supabase Checkout Error] Code: ${code || 'N/A'} | Message: ${rawMsg}${details ? ` | Details: ${details}` : ''}${hint ? ` | Hint: ${hint}` : ''}`
    );
  }

  // Network / timeout detection
  const isNetwork =
    rawMsg.includes('Failed to fetch') ||
    rawMsg.includes('NetworkError') ||
    rawMsg.includes('Load failed') ||
    rawMsg.includes('timeout') ||
    rawMsg.includes('fetch failed') ||
    rawMsg.includes('abort');

  if (isNetwork) {
    return {
      message:
        'Koneksi internet terputus atau timeout saat menghubungi server. Transaksi Anda aman. Silakan klik "Coba Lagi" untuk mengulang transaksi.',
      isNetwork: true,
      code,
      details,
      hint,
      rawMessage: rawMsg,
    };
  }

  // Business logic exceptions from RPC
  if (rawMsg.includes('sedang tidak tersedia')) {
    return {
      message: `Gagal Checkout: Terdapat produk yang tidak lagi tersedia. Silakan periksa kembali daftar pesanan. (${rawMsg})`,
      isNetwork: false,
      code,
      details,
      hint,
      rawMessage: rawMsg,
    };
  }

  if (rawMsg.includes('kurang dari total belanja')) {
    return {
      message: 'Uang tunai yang diterima kurang dari total belanja yang harus dibayar.',
      isNetwork: false,
      code,
      details,
      hint,
      rawMessage: rawMsg,
    };
  }

  if (rawMsg.includes('Uang tunai diterima wajib diisi')) {
    return {
      message: 'Nominal uang tunai diterima wajib diisi untuk metode pembayaran Tunai.',
      isNetwork: false,
      code,
      details,
      hint,
      rawMessage: rawMsg,
    };
  }

  if (rawMsg.includes('Konflik Idempotensi')) {
    return {
      message:
        'Konflik transaksi: Payload pesanan telah berubah untuk kunci transaksi ini. Silakan mulai transaksi baru.',
      isNetwork: false,
      code,
      details,
      hint,
      rawMessage: rawMsg,
    };
  }

  if (
    rawMsg.includes('harus login') ||
    rawMsg.includes('Akses Ditolak') ||
    rawMsg.includes('permission denied')
  ) {
    return {
      message: 'Sesi kasir Anda telah berakhir atau akun tidak memiliki hak akses kasir. Silakan login kembali.',
      isNetwork: false,
      code,
      details,
      hint,
      rawMessage: rawMsg,
    };
  }

  if (rawMsg.includes('tidak ditemukan di katalog')) {
    return {
      message: 'Terdapat produk dalam keranjang yang tidak ditemukan di master katalog.',
      isNetwork: false,
      code,
      details,
      hint,
      rawMessage: rawMsg,
    };
  }

  if (rawMsg.includes('Pelanggan terdaftar dengan ID')) {
    return {
      message: rawMsg,
      isNetwork: false,
      code,
      details,
      hint,
      rawMessage: rawMsg,
    };
  }

  // Fallback displaying code if present for transparent debugging
  const displayMsg = code
    ? `[${code}] ${rawMsg || 'Kesalahan database server'}`
    : rawMsg || 'Terjadi kesalahan saat memproses transaksi di server.';

  return {
    message: displayMsg,
    isNetwork: false,
    code,
    details,
    hint,
    rawMessage: rawMsg,
  };
}

/**
 * Call create_pos_checkout RPC on Supabase.
 */
export async function executePosCheckout(
  payload: CreateCheckoutPayload
): Promise<ReceiptJsonResponse> {
  const supabase = createClient();

  try {
    const { data, error } = await supabase.rpc('create_pos_checkout', {
      p_idempotency_key: payload.idempotencyKey,
      p_customer_id: payload.customerId,
      p_customer_name: payload.customerName,
      p_customer_phone: payload.customerPhone,
      p_items: payload.items as unknown as Json,
      p_discount_type: payload.discountType,
      p_discount_value: payload.discountValue,
      p_tax_rate: payload.taxRate,
      p_payment_method: payload.paymentMethod,
      p_payment_method_label: payload.paymentMethodLabel,
      p_payment_method_description: payload.paymentMethodDescription || null,
      p_cash_received: payload.cashReceived ?? null,
      p_notes: payload.notes || null,
    });

    if (error) {
      const errInfo = translateCheckoutError(error);
      throw new CheckoutError(
        errInfo.message,
        errInfo.isNetwork,
        error,
        errInfo.code,
        errInfo.details,
        errInfo.hint,
        errInfo.rawMessage
      );
    }

    if (!data) {
      throw new CheckoutError('Server tidak mengembalikan respons struk transaksi.', false);
    }

    return data as unknown as ReceiptJsonResponse;
  } catch (err: unknown) {
    if (err instanceof CheckoutError) {
      throw err;
    }
    const errInfo = translateCheckoutError(err);
    throw new CheckoutError(
      errInfo.message,
      errInfo.isNetwork,
      err,
      errInfo.code,
      errInfo.details,
      errInfo.hint,
      errInfo.rawMessage
    );
  }
}

/**
 * Map RPC receipt JSON response to frontend Order structure.
 * Uses official database calculations as final values.
 */
export function mapReceiptJsonToOrder(
  receiptJson: ReceiptJsonResponse,
  pickupSchedule?: string
): Order {
  const financial = receiptJson.financial;
  const payment = receiptJson.payment;

  const items = (receiptJson.items || []).map((it) => ({
    id: it.id,
    productId: it.product_id,
    productName: it.product_name,
    quantity: it.quantity,
    unitPrice: it.unit_price,
    totalPrice: it.subtotal,
  }));

  const itemsSummary = items.map((it) => `${it.quantity}x ${it.productName}`).join(', ');

  return {
    id: receiptJson.id,
    orderNumber: receiptJson.order_number,
    customerName: receiptJson.customer?.name || 'Pelanggan Umum',
    customerId: receiptJson.customer?.id || undefined,
    customerPhone: receiptJson.customer?.phone || undefined,
    cashierName: receiptJson.cashier?.name || undefined,
    cashierId: receiptJson.cashier?.id || undefined,
    itemsSummary,
    items,
    subtotal: financial.subtotal,
    subtotalFormatted: formatRupiah(financial.subtotal),
    discountType: financial.discount_type,
    discountValue: financial.discount_value,
    discountAmount: financial.discount_amount,
    discountAmountFormatted: formatRupiah(financial.discount_amount),
    taxRate: financial.tax_rate,
    taxAmount: financial.tax_amount,
    taxAmountFormatted: formatRupiah(financial.tax_amount),
    totalAmount: financial.total_amount,
    totalAmountFormatted: formatRupiah(financial.total_amount),
    paymentStatus: receiptJson.payment_status,
    paymentMethod: payment?.method_label || payment?.method || 'Tunai',
    paymentMethodDescription: payment?.method_description || undefined,
    paymentAmount: payment?.amount ?? financial.total_amount,
    paymentAmountFormatted: formatRupiah(payment?.amount ?? financial.total_amount),
    cashReceived: payment?.cash_received ?? undefined,
    cashReceivedFormatted:
      typeof payment?.cash_received === 'number'
        ? formatRupiah(payment.cash_received)
        : undefined,
    changeAmount: payment?.change_amount ?? undefined,
    changeAmountFormatted:
      typeof payment?.change_amount === 'number'
        ? formatRupiah(payment.change_amount)
        : undefined,
    paidAt: payment?.paid_at || receiptJson.created_at,
    pickupDate: 'Hari ini',
    pickupTime: pickupSchedule?.trim() || 'Langsung di Tempat',
    notes: receiptJson.notes || undefined,
    createdAt: receiptJson.created_at,
  };
}
