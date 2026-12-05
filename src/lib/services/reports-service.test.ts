import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatReportDateTime, getSalesReportData } from './reports-service.ts';
import type { DashboardDateRange } from '../../types/dashboard.ts';

describe('Reports Service & Export Test Suite', () => {
  it('1. formatReportDateTime memformat timestamp ISO ke WIB Indonesia dengan benar', () => {
    // 2026-10-30T07:35:00.000Z -> 14:35 WIB (UTC+7)
    const formatted = formatReportDateTime('2026-10-30T07:35:00.000Z');
    assert.match(formatted, /30 Okt 2026/);
    assert.match(formatted, /14[:.]35/);
    assert.match(formatted, /WIB/);
  });

  it('2. Menolak rentang tanggal invalid sebelum query dieksekusi', async () => {
    const invalidRange: DashboardDateRange = {
      startDate: '2026-10-31T00:00:00.000+07:00',
      endDate: '2026-10-01T00:00:00.000+07:00', // endDate < startDate
      period: 'custom',
      label: 'Invalid Range',
    };

    const result = await getSalesReportData(invalidRange);
    assert.equal(result.success, false);
    if (!result.success) {
      assert.equal(result.error.code, 'INVALID_DATE_RANGE');
    }
  });

  it('3. Memproses mock supabase client dan mengembalikan struktur data laporan lengkap', async () => {
    // Buat mock supabase client yang konsisten dengan schema DB
    const mockSupabase = {
      rpc: async (fn: string) => {
        if (fn === 'get_dashboard_summary') {
          return {
            data: {
              summary: {
                total_sales: 1500000,
                order_count: 30,
                avg_order_value: 50000,
                total_items_sold: 120,
                sales_growth_percentage: 15.5,
                order_growth_percentage: 10.0,
                previous_total_sales: 1300000,
                previous_order_count: 27,
                previous_total_items_sold: 105,
              },
              sales_trend: [
                { date: '2026-10-25', sales: 700000, orders: 14 },
                { date: '2026-10-26', sales: 800000, orders: 16 },
              ],
              top_products: [
                {
                  product_id: 'prod-1',
                  product_name: 'Donat Cokelat Meses',
                  category: 'Donat Manis',
                  image_url: null,
                  total_qty: 60,
                  total_revenue: 720000,
                },
              ],
              period: {
                start_date: '2026-10-25T00:00:00.000+07:00',
                end_date: '2026-10-27T00:00:00.000+07:00',
                period_type: 'custom',
                comparison_label: 'vs 2 hari sebelumnya',
              },
            },
            error: null,
          };
        }
        return { data: null, error: null };
      },
      from: (table: string) => {
        const queryChain: any = {
          select: () => queryChain,
          eq: () => queryChain,
          gte: () => queryChain,
          lt: () => queryChain,
          order: () => queryChain,
          then: (resolve: any) => {
            if (table === 'payments') {
              resolve({
                data: [
                  { payment_method: 'TUNAI', amount: 900000, orders: { payment_status: 'PAID' } },
                  { payment_method: 'QRIS', amount: 600000, orders: { payment_status: 'PAID' } },
                ],
                error: null,
              });
            } else if (table === 'order_items') {
              resolve({
                data: [
                  {
                    product_id: 'prod-1',
                    product_name: 'Donat Cokelat Meses',
                    quantity: 60,
                    subtotal: 720000,
                    orders: { payment_status: 'PAID' },
                  },
                  {
                    product_id: 'prod-2',
                    product_name: 'Donat Keju Spesial',
                    quantity: 40,
                    subtotal: 520000,
                    orders: { payment_status: 'PAID' },
                  },
                  {
                    product_id: 'prod-3',
                    product_name: 'Kopi Susu Gula Aren',
                    quantity: 20,
                    subtotal: 260000,
                    orders: { payment_status: 'PAID' },
                  },
                ],
                error: null,
              });
            } else if (table === 'orders') {
              resolve({
                data: [
                  {
                    id: 'ord-1',
                    order_number: 'ORD-20261026-001',
                    created_at: '2026-10-26T10:00:00.000+07:00',
                    total_amount: 50000,
                    payment_status: 'PAID',
                    cashier: { id: 'c-1', full_name: 'Budi Santoso' },
                    order_items: [{ id: 'it-1', quantity: 4 }],
                    payments: [{ payment_method: 'TUNAI', payment_method_label: 'Tunai' }],
                  },
                ],
                error: null,
              });
            } else {
              resolve({ data: [], error: null });
            }
          },
        };
        return queryChain;
      },
    };

    const validRange: DashboardDateRange = {
      startDate: '2026-10-25T00:00:00.000+07:00',
      endDate: '2026-10-27T00:00:00.000+07:00',
      period: 'custom',
      label: '25-26 Okt 2026',
    };

    const result = await getSalesReportData(validRange, {
      supabaseClient: mockSupabase as any,
    });

    assert.equal(result.success, true);
    if (result.success) {
      const data = result.data;
      // 1. Verifikasi KPI Summary
      assert.equal(data.summary.totalSales, 1500000);
      assert.equal(data.summary.orderCount, 30);
      assert.equal(data.summary.totalItemsSold, 120);

      // 2. Verifikasi Analisis Metode Pembayaran
      const tunai = data.paymentMethods.find((p) => p.method === 'TUNAI');
      const qris = data.paymentMethods.find((p) => p.method === 'QRIS');
      assert.ok(tunai);
      assert.equal(tunai?.transactionCount, 1);
      assert.equal(tunai?.totalAmount, 900000);
      assert.equal(tunai?.percentage, 60); // 900.000 / 1.500.000 = 60%

      assert.ok(qris);
      assert.equal(qris?.transactionCount, 1);
      assert.equal(qris?.totalAmount, 600000);
      assert.equal(qris?.percentage, 40); // 600.000 / 1.500.000 = 40%

      // 3. Verifikasi Analisis Produk (Best seller & Lowest seller)
      assert.equal(data.products.length, 3);
      assert.equal(data.bestSellingProduct?.productName, 'Donat Cokelat Meses');
      assert.equal(data.bestSellingProduct?.totalQty, 60);
      assert.equal(data.lowestSellingProduct?.productName, 'Kopi Susu Gula Aren');
      assert.equal(data.lowestSellingProduct?.totalQty, 20);

      // 4. Verifikasi Riwayat Transaksi Laporan
      assert.equal(data.transactions.length, 1);
      assert.equal(data.transactions[0].orderNumber, 'ORD-20261026-001');
      assert.equal(data.transactions[0].cashierName, 'Budi Santoso');
      assert.equal(data.transactions[0].itemCount, 4);
      assert.equal(data.transactions[0].paymentMethod, 'Tunai');
      assert.equal(data.transactions[0].paymentStatus, 'PAID');
    }
  });
});
