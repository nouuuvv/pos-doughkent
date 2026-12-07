import crypto from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server.js';
import { createFinanceErrorResponse } from '../../../../../lib/finance-integration/errors.ts';
import {
  checkRateLimit,
  generateRateLimitKey,
} from '../../../../../lib/finance-integration/rate-limiter.ts';
import { validateRevenueQueryParams } from '../../../../../lib/finance-integration/validator.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SAMPLE_ORDERS = [
  {
    source_order_id: '00000000-0000-4000-8000-000000000101',
    order_number: '#SAMPLE-20261201-0001',
    payment_status: 'PAID',
    created_at: '2026-12-01T09:15:00.000000+07:00',
    paid_at: '2026-12-01T09:15:05.000000+07:00',
    customer_id: '00000000-0000-4000-8000-000000000201',
    cashier: { id: '00000000-0000-4000-8000-000000000301', name: 'Kasir Contoh' },
    financials: {
      currency: 'IDR',
      gross_sales: 100000,
      discount_type: 'FIXED',
      discount_value: 10000,
      discount: 10000,
      net_sales: 90000,
      tax_rate: 11,
      tax: 9900,
      total_paid: 99900,
    },
    payment: {
      payment_id: null,
      method: 'SPLIT',
      label: 'QRIS + Tunai',
      amount: 99900,
      cash_received: 50000,
      change_amount: 100,
    },
    items: [
      {
        item_id: '00000000-0000-4000-8000-000000000401',
        product_id: '00000000-0000-4000-8000-000000000501',
        product_name: 'Box Isi 12 Classic',
        unit_price: 100000,
        quantity: 1,
        subtotal: 100000,
      },
    ],
  },
  {
    source_order_id: '00000000-0000-4000-8000-000000000102',
    order_number: '#SAMPLE-20261202-0002',
    payment_status: 'PAID',
    created_at: '2026-12-02T14:00:00.000000+07:00',
    paid_at: '2026-12-02T14:00:03.000000+07:00',
    customer_id: null,
    cashier: { id: '00000000-0000-4000-8000-000000000301', name: 'Kasir Contoh' },
    financials: {
      currency: 'IDR',
      gross_sales: 50000,
      discount_type: 'PERCENT',
      discount_value: 10,
      discount: 5000,
      net_sales: 45000,
      tax_rate: 0,
      tax: 0,
      total_paid: 45000,
    },
    payment: {
      payment_id: '00000000-0000-4000-8000-000000000602',
      method: 'QRIS',
      label: 'QRIS',
      amount: 45000,
      cash_received: null,
      change_amount: null,
    },
    items: [
      {
        item_id: '00000000-0000-4000-8000-000000000402',
        product_id: '00000000-0000-4000-8000-000000000502',
        product_name: 'Donat Cokelat',
        unit_price: 10000,
        quantity: 5,
        subtotal: 50000,
      },
    ],
  },
  {
    source_order_id: '00000000-0000-4000-8000-000000000103',
    order_number: '#SAMPLE-20261203-0003',
    payment_status: 'PAID',
    created_at: '2026-12-03T11:30:00.000000+07:00',
    paid_at: '2026-12-03T11:30:01.000000+07:00',
    customer_id: null,
    cashier: { id: '00000000-0000-4000-8000-000000000301', name: 'Kasir Contoh' },
    financials: {
      currency: 'IDR',
      gross_sales: 20000,
      discount_type: 'PERCENT',
      discount_value: 100,
      discount: 20000,
      net_sales: 0,
      tax_rate: 0,
      tax: 0,
      total_paid: 0,
    },
    payment: {
      payment_id: '00000000-0000-4000-8000-000000000603',
      method: 'TUNAI',
      label: 'Tunai',
      amount: 0,
      cash_received: 0,
      change_amount: 0,
    },
    items: [
      {
        item_id: '00000000-0000-4000-8000-000000000403',
        product_id: '00000000-0000-4000-8000-000000000503',
        product_name: 'Donat Promo 100%',
        unit_price: 20000,
        quantity: 1,
        subtotal: 20000,
      },
    ],
  },
];

export async function handleRevenueSampleRequest(request: NextRequest): Promise<NextResponse> {
  const requestId = crypto.randomUUID();
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip')?.trim() ||
    'sample-client';

  const rateLimitResult = checkRateLimit(generateRateLimitKey(`sample:${clientIp}`), {
    maxRequests: 60,
  });
  if (!rateLimitResult.isAllowed) {
    return createFinanceErrorResponse(
      'RATE_LIMIT_EXCEEDED',
      'Jumlah request melebihi batas 60 request per menit.',
      429,
      rateLimitResult.headers,
      { requestId }
    );
  }

  const sp = request.nextUrl.searchParams;
  const validation = validateRevenueQueryParams({
    from: sp.get('from') ?? '2026-12-01',
    to: sp.get('to') ?? '2026-12-08',
    limit: sp.get('limit'),
    cursor: sp.get('cursor'),
    payment_method: sp.get('payment_method'),
  });

  if (!validation.isValid) {
    return createFinanceErrorResponse(
      validation.errorCode,
      validation.errorMessage,
      400,
      rateLimitResult.headers,
      {
        hint: validation.errorHint,
        details: validation.errorDetails,
        requestId,
      }
    );
  }

  const { from, to, limit, payment_method } = validation.data;
  const fromMs = new Date(from).getTime();
  const toMs = new Date(to).getTime();

  const filtered = SAMPLE_ORDERS.filter((o) => {
    const t = new Date(o.created_at).getTime();
    if (t < fromMs || t >= toMs) return false;
    if (payment_method !== 'ALL' && o.payment.method !== payment_method) return false;
    return true;
  }).slice(0, limit);

  const summary = {
    record_count: filtered.length,
    total_gross_sales: filtered.reduce((s, o) => s + o.financials.gross_sales, 0),
    total_discount: filtered.reduce((s, o) => s + o.financials.discount, 0),
    total_net_sales: filtered.reduce((s, o) => s + o.financials.net_sales, 0),
    total_tax: filtered.reduce((s, o) => s + o.financials.tax, 0),
    total_paid: filtered.reduce((s, o) => s + o.financials.total_paid, 0),
  };

  const headers = new Headers(rateLimitResult.headers);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('X-Sample-Data', 'true');
  headers.set('X-Request-Id', requestId);

  return NextResponse.json(
    {
      sample: true,
      source_system: 'pos-puri-donuts',
      version: '1.2',
      generated_at: new Date().toISOString(),
      period: { from, to, timezone: 'Asia/Jakarta' },
      summary,
      data: filtered,
      pagination: {
        limit,
        has_more: false,
        next_cursor: null,
      },
    },
    { status: 200, headers }
  );
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handleRevenueSampleRequest(request);
}
