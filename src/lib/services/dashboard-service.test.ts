import test from 'node:test';
import assert from 'node:assert/strict';
import { getDashboardSummary, normalizeDashboardSummary } from './dashboard-service.ts';
import type { DashboardDateRange } from '../../types/dashboard.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../types/database.types.ts';

// Helper mock builder untuk Supabase Client
function createMockSupabaseClient(config: {
  rpcResult?: { data: unknown; error: unknown; status?: number };
  onRpcCall?: (fnName: string, args: Record<string, unknown>) => void;
}) {
  return {
    rpc: async (fnName: string, args: Record<string, unknown>) => {
      config.onRpcCall?.(fnName, args);
      return (
        config.rpcResult ?? {
          data: null,
          error: null,
          status: 200,
        }
      );
    },
  } as unknown as SupabaseClient<Database>;
}

test('Dashboard Service & RPC Contract Test Suite', async (t) => {
  const sampleDateRange: DashboardDateRange = {
    startDate: '2026-10-30T00:00:00+07:00',
    endDate: '2026-10-31T00:00:00+07:00',
    period: 'today',
    label: 'Hari Ini',
  };

  await t.test('1. Response RPC valid sesuai kontrak aktual get_dashboard_summary', async () => {
    let calledFunction = '';
    let calledArgs: Record<string, unknown> = {};

    const actualRpcPayload = {
      period: {
        start_date: '2026-10-30T00:00:00+07:00',
        end_date: '2026-10-31T00:00:00+07:00',
        timezone: 'Asia/Jakarta',
      },
      summary: {
        total_sales: 1500000,
        order_count: 25,
        avg_order_value: 60000,
        total_items_sold: 80,
        previous_total_sales: 1200000,
        previous_order_count: 20,
        previous_total_items_sold: 65,
      },
      sales_trend: [
        {
          date: '2026-10-30',
          sales: 1500000,
          orders: 25,
        },
      ],
      top_products: [
        {
          product_id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
          product_name: 'Donat Cokelat',
          category: 'Signature',
          image_url: 'https://images.unsplash.com/choco.jpg',
          total_qty: 30,
          total_revenue: 450000,
        },
      ],
    };

    const mockClient = createMockSupabaseClient({
      onRpcCall: (fn, args) => {
        calledFunction = fn;
        calledArgs = args;
      },
      rpcResult: { data: actualRpcPayload, error: null, status: 200 },
    });

    const result = await getDashboardSummary(sampleDateRange, {
      supabaseClient: mockClient,
    });

    assert.equal(result.success, true);
    assert.equal(calledFunction, 'get_dashboard_summary');
    assert.deepEqual(calledArgs, {
      p_start_date: sampleDateRange.startDate,
      p_end_date: sampleDateRange.endDate,
    });

    assert.ok(result.data);
    assert.equal(result.data.summary.totalSales, 1500000);
    assert.equal(result.data.summary.totalSalesFormatted, 'Rp 1.500.000');
    assert.equal(result.data.summary.orderCount, 25);
    assert.equal(result.data.summary.avgOrderValue, 60000);
    assert.equal(result.data.summary.avgOrderValueFormatted, 'Rp 60.000');
    assert.equal(result.data.summary.totalItemsSold, 80);
    assert.equal(result.data.summary.previousTotalSales, 1200000);
    assert.equal(result.data.summary.previousTotalSalesFormatted, 'Rp 1.200.000');
    assert.equal(result.data.summary.previousOrderCount, 20);
    assert.equal(result.data.summary.previousTotalItemsSold, 65);
    assert.equal(result.data.summary.salesGrowthPercentage, 25);
    assert.equal(result.data.summary.orderGrowthPercentage, 25);
  });

  await t.test('2. Response tanpa transaksi (Empty State dengan COALESCE)', async () => {
    const emptyStatePayload = {
      period: {
        start_date: '2026-10-30T00:00:00+07:00',
        end_date: '2026-10-31T00:00:00+07:00',
        timezone: 'Asia/Jakarta',
      },
      summary: {
        total_sales: 0,
        order_count: 0,
        avg_order_value: 0,
        total_items_sold: 0,
        previous_total_sales: 0,
        previous_order_count: 0,
        previous_total_items_sold: 0,
      },
      sales_trend: [],
      top_products: [],
    };

    const mockClient = createMockSupabaseClient({
      rpcResult: { data: emptyStatePayload, error: null, status: 200 },
    });

    const result = await getDashboardSummary(sampleDateRange, {
      supabaseClient: mockClient,
    });

    assert.equal(result.success, true);
    assert.ok(result.data);
    assert.equal(result.data.summary.totalSales, 0);
    assert.equal(result.data.summary.totalSalesFormatted, 'Rp 0');
    assert.equal(result.data.summary.orderCount, 0);
    assert.equal(result.data.summary.avgOrderValue, 0);
    assert.equal(result.data.summary.totalItemsSold, 0);
    assert.equal(result.data.summary.salesGrowthPercentage, null);
    assert.equal(result.data.summary.orderGrowthPercentage, null);
    assert.deepEqual(result.data.salesTrend, []);
    assert.deepEqual(result.data.topProducts, []);
  });

  await t.test('3. Penanganan string numeric PostgreSQL numeric(12,2)', () => {
    const payloadWithNumericStrings = {
      period: {
        start_date: '2026-10-30T00:00:00+07:00',
        end_date: '2026-10-31T00:00:00+07:00',
      },
      summary: {
        total_sales: '2450000.50',
        order_count: '32',
        avg_order_value: '76562.52',
        total_items_sold: '95',
        previous_total_sales: '1800000.00',
        previous_order_count: '24',
        previous_total_items_sold: '70',
      },
      sales_trend: [
        {
          date: '2026-10-30',
          sales: '2450000.50',
          orders: '32',
        },
      ],
      top_products: [
        {
          product_id: null,
          product_name: 'Donat Klasik',
          category: 'Classic',
          image_url: null,
          total_qty: '40',
          total_revenue: '400000',
        },
      ],
    };

    const normalized = normalizeDashboardSummary(payloadWithNumericStrings, sampleDateRange);
    assert.equal(typeof normalized.summary.totalSales, 'number');
    assert.equal(normalized.summary.totalSales, 2450000.5);
    assert.equal(normalized.summary.orderCount, 32);
    assert.equal(normalized.salesTrend[0].sales, 2450000.5);
    assert.equal(normalized.topProducts[0].totalQty, 40);
    assert.equal(normalized.topProducts[0].totalRevenue, 400000);
  });

  await t.test('4. Verifikasi pemetaan array sales_trend', () => {
    const payload = {
      summary: {
        total_sales: 500000,
        order_count: 5,
        avg_order_value: 100000,
        total_items_sold: 15,
        previous_total_sales: 0,
        previous_order_count: 0,
        previous_total_items_sold: 0,
      },
      sales_trend: [
        { date: '2026-10-29', sales: 200000, orders: 2 },
        { date: '2026-10-30', sales: 300000, orders: 3 },
      ],
      top_products: [],
    };

    const normalized = normalizeDashboardSummary(payload, sampleDateRange);
    assert.equal(normalized.salesTrend.length, 2);
    assert.equal(normalized.salesTrend[0].date, '2026-10-29');
    assert.equal(normalized.salesTrend[0].sales, 200000);
    assert.equal(normalized.salesTrend[0].salesFormatted, 'Rp 200.000');
    assert.equal(normalized.salesTrend[0].orders, 2);
    assert.equal(normalized.salesTrend[1].salesFormatted, 'Rp 300.000');
  });

  await t.test('5. Verifikasi pemetaan array top_products', () => {
    const payload = {
      summary: {
        total_sales: 1000000,
        order_count: 10,
        avg_order_value: 100000,
        total_items_sold: 50,
        previous_total_sales: 0,
        previous_order_count: 0,
        previous_total_items_sold: 0,
      },
      sales_trend: [],
      top_products: [
        {
          product_id: 'prod-001',
          product_name: 'Donat Cokelat Ganache',
          category: 'Signature',
          image_url: 'https://example.com/ganache.jpg',
          total_qty: 25,
          total_revenue: 500000,
        },
      ],
    };

    const normalized = normalizeDashboardSummary(payload, sampleDateRange);
    assert.equal(normalized.topProducts.length, 1);
    const p = normalized.topProducts[0];
    assert.equal(p.productId, 'prod-001');
    assert.equal(p.productName, 'Donat Cokelat Ganache');
    assert.equal(p.category, 'Signature');
    assert.equal(p.imageUrl, 'https://example.com/ganache.jpg');
    assert.equal(p.totalQty, 25);
    assert.equal(p.totalRevenue, 500000);
    assert.equal(p.totalRevenueFormatted, 'Rp 500.000');
  });

  await t.test('6. Verifikasi nilai nullable untuk product_id dan image_url', () => {
    const payload = {
      summary: {
        total_sales: 200000,
        order_count: 2,
        avg_order_value: 100000,
        total_items_sold: 10,
        previous_total_sales: 0,
        previous_order_count: 0,
        previous_total_items_sold: 0,
      },
      sales_trend: [],
      top_products: [
        {
          product_id: null, // Produk telah dihapus dari DB (ON DELETE SET NULL)
          product_name: 'Donat Spesial Musiman',
          category: 'Seasonal',
          image_url: null, // Tidak ada foto
          total_qty: 10,
          total_revenue: 200000,
        },
      ],
    };

    const normalized = normalizeDashboardSummary(payload, sampleDateRange);
    assert.equal(normalized.topProducts[0].productId, null);
    assert.equal(normalized.topProducts[0].imageUrl, null);
  });

  await t.test('7. Verifikasi metrik periode sebelumnya (previous-period metrics & growth)', () => {
    const payload = {
      summary: {
        total_sales: 3000000,
        order_count: 50,
        avg_order_value: 60000,
        total_items_sold: 120,
        previous_total_sales: 2000000, // +50%
        previous_order_count: 40,       // +25%
        previous_total_items_sold: 90,
      },
      sales_trend: [],
      top_products: [],
    };

    const normalized = normalizeDashboardSummary(payload, sampleDateRange);
    assert.equal(normalized.summary.previousTotalSales, 2000000);
    assert.equal(normalized.summary.previousTotalSalesFormatted, 'Rp 2.000.000');
    assert.equal(normalized.summary.previousOrderCount, 40);
    assert.equal(normalized.summary.previousTotalItemsSold, 90);
    assert.equal(normalized.summary.salesGrowthPercentage, 50);
    assert.equal(normalized.summary.orderGrowthPercentage, 25);
  });

  await t.test('8. Response malformed ditolak dengan MALFORMED_RPC_RESPONSE dan tidak diubah ke nol secara diam-diam', async () => {
    // Skenario A: Bukan objek
    const mockClientA = createMockSupabaseClient({
      rpcResult: { data: 'String tidak valid', error: null, status: 200 },
    });
    const resA = await getDashboardSummary(sampleDateRange, { supabaseClient: mockClientA });
    assert.equal(resA.success, false);
    assert.equal(resA.error?.code, 'MALFORMED_RPC_RESPONSE');

    // Skenario B: Objek summary hilang
    const mockClientB = createMockSupabaseClient({
      rpcResult: { data: { sales_trend: [], top_products: [] }, error: null, status: 200 },
    });
    const resB = await getDashboardSummary(sampleDateRange, { supabaseClient: mockClientB });
    assert.equal(resB.success, false);
    assert.equal(resB.error?.code, 'MALFORMED_RPC_RESPONSE');

    // Skenario C: Field total_sales bernilai null (karena COALESCE di RPC menjamin angka)
    const mockClientC = createMockSupabaseClient({
      rpcResult: {
        data: {
          summary: {
            total_sales: null, // Melanggar kontrak COALESCE
            order_count: 10,
            avg_order_value: 50000,
            total_items_sold: 20,
            previous_total_sales: 0,
            previous_order_count: 0,
            previous_total_items_sold: 0,
          },
          sales_trend: [],
          top_products: [],
        },
        error: null,
        status: 200,
      },
    });
    const resC = await getDashboardSummary(sampleDateRange, { supabaseClient: mockClientC });
    assert.equal(resC.success, false);
    assert.equal(resC.error?.code, 'MALFORMED_RPC_RESPONSE');

    // Skenario D: Field numerik bernilai non-finite (Infinity atau NaN string)
    const mockClientD = createMockSupabaseClient({
      rpcResult: {
        data: {
          summary: {
            total_sales: Infinity,
            order_count: 10,
            avg_order_value: 50000,
            total_items_sold: 20,
            previous_total_sales: 0,
            previous_order_count: 0,
            previous_total_items_sold: 0,
          },
          sales_trend: [],
          top_products: [],
        },
        error: null,
        status: 200,
      },
    });
    const resD = await getDashboardSummary(sampleDateRange, { supabaseClient: mockClientD });
    assert.equal(resD.success, false);
    assert.equal(resD.error?.code, 'MALFORMED_RPC_RESPONSE');
  });

  await t.test('9. Penanganan error Supabase RPC (42501 permission denied)', async () => {
    const mockClient = createMockSupabaseClient({
      rpcResult: {
        data: null,
        error: {
          code: '42501',
          message: 'permission denied for function get_dashboard_summary',
          details: 'SELECT pg_catalog.pg_proc...',
        },
        status: 401,
      },
    });

    const result = await getDashboardSummary(sampleDateRange, {
      supabaseClient: mockClient,
    });

    assert.equal(result.success, false);
    assert.ok(result.error);
    assert.equal(result.error.code, '42501');
    assert.equal(result.error.status, 401);
    assert.match(result.error.userMessage, /Akses ditolak/);
    assert.doesNotMatch(result.error.userMessage, /pg_proc/);
  });

  await t.test('10. Date range invalid ditolak SEBELUM database RPC dipanggil', async () => {
    let rpcWasCalled = false;

    const mockClient = createMockSupabaseClient({
      onRpcCall: () => {
        rpcWasCalled = true;
      },
      rpcResult: { data: null, error: null },
    });

    const invalidDateRange: DashboardDateRange = {
      startDate: '2026-10-31T00:00:00+07:00',
      endDate: '2026-10-30T00:00:00+07:00', // start > end
      period: 'custom',
      label: 'Invalid Range',
    };

    const result = await getDashboardSummary(invalidDateRange, {
      supabaseClient: mockClient,
    });

    assert.equal(rpcWasCalled, false);
    assert.equal(result.success, false);
    assert.ok(result.error);
    assert.equal(result.error.code, 'INVALID_DATE_RANGE');
  });

  await t.test('11. TIDAK ADA FALLBACK DUMMY DATA saat RPC gagal', async () => {
    const mockClient = createMockSupabaseClient({
      rpcResult: {
        data: null,
        error: { code: '500', message: 'Internal Server Error' },
        status: 500,
      },
    });

    const result = await getDashboardSummary(sampleDateRange, {
      supabaseClient: mockClient,
    });

    assert.equal(result.success, false);
    assert.equal(result.data, undefined);
    assert.ok(result.error);
    assert.equal(result.error.code, '500');
  });
});
