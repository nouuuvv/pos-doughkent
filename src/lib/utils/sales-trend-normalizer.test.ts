import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSalesTrendInterval,
  formatChartDateLabel,
} from './sales-trend-normalizer.ts';
import type { DashboardDateRange, SalesTrendPoint } from '../../types/dashboard.ts';

test('Sales Trend Normalizer Test Suite', async (t) => {
  await t.test('1. Mengisi tanggal kosong di antara rentang tanggal yang dipilih', () => {
    const dateRange: DashboardDateRange = {
      startDate: '2026-10-24T00:00:00+07:00',
      endDate: '2026-10-28T00:00:00+07:00', // 4 hari kalender: 24, 25, 26, 27 Okt
      period: 'last_7_days',
      label: 'Test Range',
    };

    const sparseTrend: SalesTrendPoint[] = [
      { date: '2026-10-24', sales: 150000, salesFormatted: 'Rp 150.000', orders: 3 },
      { date: '2026-10-27', sales: 200000, salesFormatted: 'Rp 200.000', orders: 4 },
    ];

    const normalized = normalizeSalesTrendInterval(sparseTrend, dateRange);

    assert.equal(normalized.length, 4);
    assert.equal(normalized[0].date, '2026-10-24');
    assert.equal(normalized[0].sales, 150000);

    // 25 dan 26 Okt harus bernilai nol
    assert.equal(normalized[1].date, '2026-10-25');
    assert.equal(normalized[1].sales, 0);
    assert.equal(normalized[1].orders, 0);

    assert.equal(normalized[2].date, '2026-10-26');
    assert.equal(normalized[2].sales, 0);

    assert.equal(normalized[3].date, '2026-10-27');
    assert.equal(normalized[3].sales, 200000);
  });

  await t.test('2. Data kosong menghasilkan interval tanggal bernilai nol', () => {
    const dateRange: DashboardDateRange = {
      startDate: '2026-10-30T00:00:00+07:00',
      endDate: '2026-10-31T00:00:00+07:00',
      period: 'today',
      label: 'Hari Ini',
    };

    const normalized = normalizeSalesTrendInterval([], dateRange);

    assert.equal(normalized.length, 1);
    assert.equal(normalized[0].date, '2026-10-30');
    assert.equal(normalized[0].sales, 0);
    assert.equal(normalized[0].orders, 0);
  });

  await t.test('3. Format label tanggal kalender dalam bahasa Indonesia', () => {
    assert.equal(formatChartDateLabel('2026-10-30'), '30 Okt');
    assert.equal(formatChartDateLabel('2026-08-17'), '17 Agu');
  });
});
