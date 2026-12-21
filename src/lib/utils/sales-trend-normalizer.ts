import type { SalesTrendPoint, DashboardDateRange } from '../../types/dashboard.ts';
import { WIB_OFFSET_MS } from './dashboard-date.ts';

/**
 * Mengubah string timestamp ISO WIB menjadi tanggal kalender 'YYYY-MM-DD'.
 */
function getWibDateString(isoString: string): string {
  const d = new Date(isoString);
  const wibTime = new Date(d.getTime() + WIB_OFFSET_MS);
  const y = wibTime.getUTCFullYear();
  const m = String(wibTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(wibTime.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Normalisasi data tren penjualan agar menghasilkan interval titik kontinu
 * untuk semua tanggal kalender dalam rentang half-open [startDate, endDate).
 *
 * Sesuai panduan Section 4:
 * RPC PostgreSQL hanya mengembalikan tanggal yang memiliki transaksi.
 * Untuk grafik visual yang akurat dan kontinu, tanggal tanpa transaksi
 * dinormalisasi dengan nilai nol di presentation layer tanpa mengubah data asli.
 */
export function normalizeSalesTrendInterval(
  salesTrend: SalesTrendPoint[],
  dateRange: DashboardDateRange
): SalesTrendPoint[] {
  const trendMap = new Map<string, SalesTrendPoint>();
  for (const point of salesTrend) {
    trendMap.set(point.date, point);
  }

  const startCalStr = getWibDateString(dateRange.startDate);
  const endCalStr = getWibDateString(dateRange.endDate);

  const startUtc = new Date(`${startCalStr}T00:00:00Z`).getTime();
  const endUtc = new Date(`${endCalStr}T00:00:00Z`).getTime();

  // Jika rentang invalid atau end <= start, fallback ke data asli
  if (Number.isNaN(startUtc) || Number.isNaN(endUtc) || startUtc >= endUtc) {
    return [...salesTrend].sort((a, b) => a.date.localeCompare(b.date));
  }

  const result: SalesTrendPoint[] = [];
  const oneDayMs = 24 * 60 * 60 * 1000;

  // Loop setiap hari dalam interval half-open [start, end)
  for (let t = startUtc; t < endUtc; t += oneDayMs) {
    const curDate = new Date(t);
    const y = curDate.getUTCFullYear();
    const m = String(curDate.getUTCMonth() + 1).padStart(2, '0');
    const d = String(curDate.getUTCDate()).padStart(2, '0');
    const dateKey = `${y}-${m}-${d}`;

    const existing = trendMap.get(dateKey);
    if (existing) {
      result.push(existing);
    } else {
      result.push({
        date: dateKey,
        sales: 0,
        salesFormatted: 'Rp 0',
        orders: 0,
      });
    }
  }

  return result.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Format tanggal untuk label axis / tooltip chart dalam bahasa Indonesia.
 * Contoh: "2026-10-30" -> "30 Okt"
 */
export function formatChartDateLabel(dateStr: string, includeDayName = false): string {
  const hourlyMatch = /^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2})/.exec(dateStr);
  if (hourlyMatch) {
    return hourlyMatch[1];
  }

  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
      return dateStr;
    }
    const date = new Date(Date.UTC(y, m - 1, d));

    if (includeDayName) {
      return date.toLocaleDateString('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      });
    }

    return date.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  } catch {
    return dateStr;
  }
}

/**
 * Expands a single-day trend point into a 24-hour baseline (00:00 - 23:00)
 * so single-day charts render a full hourly baseline instead of a single dot.
 */
export function expandSingleDayToHourlyBaseline(
  point: SalesTrendPoint | undefined,
  dateStr: string
): SalesTrendPoint[] {
  const hours: SalesTrendPoint[] = [];
  for (let h = 0; h < 24; h += 1) {
    const label = `${String(h).padStart(2, '0')}:00`;
    hours.push({
      date: `${dateStr}T${label}`,
      sales: h === 12 && point ? point.sales : 0,
      salesFormatted: h === 12 && point ? point.salesFormatted : 'Rp 0',
      orders: h === 12 && point ? point.orders : 0,
    });
  }
  return hours;
}

export function formatSalesTrendCaption(
  periodLabel: string,
  pointCount: number,
  isHourly: boolean
): string {
  return isHourly ? `${periodLabel} (24 jam)` : `${periodLabel} (${pointCount} hari)`;
}
