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

  test('4. Expands single-day trend into 24-hour baseline', async () => {
    const { expandSingleDayToHourlyBaseline } = await import('./sales-trend-normalizer.ts');
    const hours = expandSingleDayToHourlyBaseline(
      { date: '2026-12-19', sales: 150000, salesFormatted: 'Rp 150.000', orders: 3 },
      '2026-12-19'
    );
    assert.equal(hours.length, 24);
    assert.equal(hours[0].date, '2026-12-19T00:00');
    assert.equal(hours[23].date, '2026-12-19T23:00');
    assert.equal(hours[12].sales, 150000);
  });

  test('5. Formats hourly bucket labels as HH:00 and builds hourly/daily captions', async () => {
    const { formatChartDateLabel, formatSalesTrendCaption } = await import(
      './sales-trend-normalizer.ts'
    );
    assert.equal(formatChartDateLabel('2026-12-19T00:00'), '00:00');
    assert.equal(formatChartDateLabel('2026-12-19T14:00'), '14:00');
    assert.equal(formatSalesTrendCaption('Hari Ini', 24, true), 'Hari Ini (24 jam)');
    assert.equal(formatSalesTrendCaption('7 Hari Terakhir', 7, false), '7 Hari Terakhir (7 hari)');
  });
