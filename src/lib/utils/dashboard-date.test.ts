import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getWibCalendarDate,
  validateDateRange,
  getTodayRange,
  getYesterdayRange,
  getLast7DaysRange,
  getLast30DaysRange,
  getThisMonthRange,
  getCustomDateRange,
} from './dashboard-date.ts';

test('WIB Date Utilities Test Suite', async (t) => {
  await t.test('1. Hari ini WIB menghasilkan interval half-open yang benar', () => {
    // 2026-10-30 12:30:00 WIB (05:30:00 UTC)
    const ref = new Date('2026-10-30T05:30:00Z');
    const range = getTodayRange(ref);

    assert.equal(range.period, 'today');
    assert.equal(range.startDate, '2026-10-30T00:00:00+07:00');
    assert.equal(range.endDate, '2026-10-31T00:00:00+07:00');

    // Pastikan interval [start, end) valid
    const validation = validateDateRange(range.startDate, range.endDate);
    assert.equal(validation.isValid, true);

    // Durasi tepat 24 jam (86400000 ms)
    const durationMs = new Date(range.endDate).getTime() - new Date(range.startDate).getTime();
    assert.equal(durationMs, 24 * 60 * 60 * 1000);
  });

  await t.test('2. Kemarin WIB menghasilkan interval kemarin tepat 24 jam', () => {
    const ref = new Date('2026-10-30T05:30:00Z');
    const range = getYesterdayRange(ref);

    assert.equal(range.period, 'yesterday');
    assert.equal(range.startDate, '2026-10-29T00:00:00+07:00');
    assert.equal(range.endDate, '2026-10-30T00:00:00+07:00');

    const durationMs = new Date(range.endDate).getTime() - new Date(range.startDate).getTime();
    assert.equal(durationMs, 24 * 60 * 60 * 1000);
  });

  await t.test('3. Tujuh hari terakhir: 7 hari kalender penuh TERMASUK hari ini', () => {
    // 30 Oktober 2026 WIB -> 7 hari kalender: 24, 25, 26, 27, 28, 29, 30 Okt
    const ref = new Date('2026-10-30T10:00:00Z');
    const range = getLast7DaysRange(ref);

    assert.equal(range.period, 'last_7_days');
    assert.equal(range.startDate, '2026-10-24T00:00:00+07:00');
    assert.equal(range.endDate, '2026-10-31T00:00:00+07:00');

    // Durasi tepat 7 * 24 jam
    const durationMs = new Date(range.endDate).getTime() - new Date(range.startDate).getTime();
    assert.equal(durationMs, 7 * 24 * 60 * 60 * 1000);
  });

  await t.test('3b. 30 hari terakhir: 30 hari kalender penuh TERMASUK hari ini', () => {
    const ref = new Date('2026-10-30T10:00:00Z');
    const range = getLast30DaysRange(ref);

    assert.equal(range.period, 'last_30_days');
    assert.equal(range.startDate, '2026-10-01T00:00:00+07:00');
    assert.equal(range.endDate, '2026-10-31T00:00:00+07:00');

    // Durasi tepat 30 * 24 jam
    const durationMs = new Date(range.endDate).getTime() - new Date(range.startDate).getTime();
    assert.equal(durationMs, 30 * 24 * 60 * 60 * 1000);
  });

  await t.test('4. Bulan ini WIB: awal bulan hingga awal bulan berikutnya', () => {
    const ref = new Date('2026-10-15T10:00:00Z');
    const range = getThisMonthRange(ref);

    assert.equal(range.period, 'this_month');
    assert.equal(range.startDate, '2026-10-01T00:00:00+07:00');
    assert.equal(range.endDate, '2026-11-01T00:00:00+07:00');

    // Oktober memiliki 31 hari = 31 * 24 jam
    const durationMs = new Date(range.endDate).getTime() - new Date(range.startDate).getTime();
    assert.equal(durationMs, 31 * 24 * 60 * 60 * 1000);
  });

  await t.test('5. Pergantian bulan: Hari Ini pada 1 November menangani Kemarin di Oktober', () => {
    // 1 November 2026 08:00:00 WIB (01:00:00 UTC)
    const ref = new Date('2026-11-01T01:00:00Z');

    const today = getTodayRange(ref);
    assert.equal(today.startDate, '2026-11-01T00:00:00+07:00');
    assert.equal(today.endDate, '2026-11-02T00:00:00+07:00');

    const yesterday = getYesterdayRange(ref);
    assert.equal(yesterday.startDate, '2026-10-31T00:00:00+07:00');
    assert.equal(yesterday.endDate, '2026-11-01T00:00:00+07:00');

    const last7Days = getLast7DaysRange(ref);
    // 7 hari kalender: 26, 27, 28, 29, 30, 31 Okt, 1 Nov
    assert.equal(last7Days.startDate, '2026-10-26T00:00:00+07:00');
    assert.equal(last7Days.endDate, '2026-11-02T00:00:00+07:00');
  });

  await t.test('6. Pergantian tahun: Desember ke Januari tahun berikutnya', () => {
    // 31 Desember 2026 23:30:00 WIB (16:30:00 UTC)
    const refDec31 = new Date('2026-12-31T16:30:00Z');
    const todayDec31 = getTodayRange(refDec31);

    assert.equal(todayDec31.startDate, '2026-12-31T00:00:00+07:00');
    assert.equal(todayDec31.endDate, '2027-01-01T00:00:00+07:00');

    const monthDec = getThisMonthRange(refDec31);
    assert.equal(monthDec.startDate, '2026-12-01T00:00:00+07:00');
    assert.equal(monthDec.endDate, '2027-01-01T00:00:00+07:00');

    // 1 Januari 2027 00:05:00 WIB (31 Des 2026 17:05:00 UTC)
    const refJan1 = new Date('2026-12-31T17:05:00Z');
    const todayJan1 = getTodayRange(refJan1);

    assert.equal(todayJan1.startDate, '2027-01-01T00:00:00+07:00');
    assert.equal(todayJan1.endDate, '2027-01-02T00:00:00+07:00');

    const yesterdayJan1 = getYesterdayRange(refJan1);
    assert.equal(yesterdayJan1.startDate, '2026-12-31T00:00:00+07:00');
    assert.equal(yesterdayJan1.endDate, '2027-01-01T00:00:00+07:00');

    const last7DaysJan1 = getLast7DaysRange(refJan1);
    // 7 hari: 26, 27, 28, 29, 30, 31 Des 2026, 1 Jan 2027
    assert.equal(last7DaysJan1.startDate, '2026-12-26T00:00:00+07:00');
    assert.equal(last7DaysJan1.endDate, '2027-01-02T00:00:00+07:00');
  });

  await t.test('7. Rentang kustom valid', () => {
    // Rentang 1 hari: 2026-10-10 s/d 2026-10-10
    const singleDay = getCustomDateRange('2026-10-10', '2026-10-10');
    assert.equal(singleDay.startDate, '2026-10-10T00:00:00+07:00');
    assert.equal(singleDay.endDate, '2026-10-11T00:00:00+07:00');

    // Rentang multi hari: 2026-10-01 s/d 2026-10-05 (5 hari kalender)
    const multiDay = getCustomDateRange('2026-10-01', '2026-10-05');
    assert.equal(multiDay.startDate, '2026-10-01T00:00:00+07:00');
    assert.equal(multiDay.endDate, '2026-10-06T00:00:00+07:00');

    const durationMs = new Date(multiDay.endDate).getTime() - new Date(multiDay.startDate).getTime();
    assert.equal(durationMs, 5 * 24 * 60 * 60 * 1000);
  });

  await t.test('8. Rentang kustom tidak valid ditolak dengan error deskriptif', () => {
    // Tanggal awal melebihi tanggal akhir
    assert.throws(() => {
      getCustomDateRange('2026-10-15', '2026-10-10');
    }, /Rentang tanggal tidak valid/);

    // Format tidak valid
    assert.throws(() => {
      getCustomDateRange('15-10-2026', '2026-10-20');
    }, /Format tanggal awal tidak valid/);

    // Tanggal kalender tidak eksis: 30 Februari
    assert.throws(() => {
      getCustomDateRange('2026-02-30', '2026-03-01');
    }, /Format tanggal awal tidak valid/);

    // 29 Februari pada tahun non-kabisat (2025)
    assert.throws(() => {
      getCustomDateRange('2025-02-29', '2025-03-01');
    }, /Format tanggal awal tidak valid/);

    // 29 Februari pada tahun kabisat (2024) -> HARUS VALID
    assert.doesNotThrow(() => {
      getCustomDateRange('2024-02-29', '2024-03-01');
    });
  });

  await t.test('9. Timestamp di sekitar batas pergantian hari WIB (boundary testing)', () => {
    // Tepat 1 milidetik sebelum tengah malam WIB: 2026-10-29 23:59:59.999 WIB -> UTC 16:59:59.999
    const beforeMidnight = new Date('2026-10-29T16:59:59.999Z');
    const calBefore = getWibCalendarDate(beforeMidnight);
    assert.equal(calBefore.day, 29);
    assert.equal(calBefore.month, 10);
    assert.equal(calBefore.year, 2026);

    // Tepat pada tengah malam WIB: 2026-10-30 00:00:00.000 WIB -> UTC 17:00:00.000 (hari sebelumnya)
    const atMidnight = new Date('2026-10-29T17:00:00.000Z');
    const calAt = getWibCalendarDate(atMidnight);
    assert.equal(calAt.day, 30);
    assert.equal(calAt.month, 10);
    assert.equal(calAt.year, 2026);

    // 1 milidetik setelah tengah malam WIB: 2026-10-30 00:00:00.001 WIB -> UTC 17:00:00.001
    const afterMidnight = new Date('2026-10-29T17:00:00.001Z');
    const calAfter = getWibCalendarDate(afterMidnight);
    assert.equal(calAfter.day, 30);
    assert.equal(calAfter.month, 10);
    assert.equal(calAfter.year, 2026);
  });
});
