/**
 * Utilitas Tanggal & Periode Dashboard POS Puri Donuts
 *
 * Zona Waktu Resmi: Asia/Jakarta (WIB, UTC+07:00).
 * Interval: Half-Open [start, end) di mana `timestamp >= start AND timestamp < end`.
 *
 * Seluruh fungsi perhitungan tanggal tidak bergantung pada timezone lokal server/browser.
 */

export type DashboardPeriod =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'custom';

export interface DashboardDateRange {
  startDate: string; // ISO 8601 dengan offset WIB: YYYY-MM-DDTHH:mm:ss+07:00
  endDate: string;   // ISO 8601 dengan offset WIB: YYYY-MM-DDTHH:mm:ss+07:00 [start, end)
  period: DashboardPeriod;
  label: string;
}

export interface WibCalendarDate {
  year: number;
  month: number; // 1-12
  day: number;   // 1-31
}

/** Offset konstan zona waktu Asia/Jakarta (WIB, UTC+07:00) dalam milidetik */
export const WIB_OFFSET_HOURS = 7;
export const WIB_OFFSET_MS = WIB_OFFSET_HOURS * 60 * 60 * 1000;

/**
 * Mengambil komponen tanggal kalender (tahun, bulan 1-12, hari 1-31)
 * berdasarkan zona waktu Asia/Jakarta (WIB).
 */
export function getWibCalendarDate(date: Date = new Date()): WibCalendarDate {
  // Geser timestamp UTC sebesar +7 jam untuk mendapatkan kalender WIB secara deterministik
  const wibTime = new Date(date.getTime() + WIB_OFFSET_MS);
  return {
    year: wibTime.getUTCFullYear(),
    month: wibTime.getUTCMonth() + 1,
    day: wibTime.getUTCDate(),
  };
}

/**
 * Format timestamp kalender WIB menjadi string ISO 8601 ber-offset +07:00.
 * Contoh: 2026-10-30T00:00:00+07:00
 */
export function formatWibIso(
  year: number,
  monthIndex: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0
): string {
  // Gunakan Date.UTC untuk normalisasi overflow hari/bulan otomatis
  const utcMs = Date.UTC(year, monthIndex, day, hour, minute, second) - WIB_OFFSET_MS;
  const d = new Date(utcMs);
  const wibTime = new Date(d.getTime() + WIB_OFFSET_MS);

  const pad = (n: number) => String(n).padStart(2, '0');
  const y = String(wibTime.getUTCFullYear()).padStart(4, '0');
  const m = pad(wibTime.getUTCMonth() + 1);
  const dayStr = pad(wibTime.getUTCDate());
  const h = pad(wibTime.getUTCHours());
  const min = pad(wibTime.getUTCMinutes());
  const s = pad(wibTime.getUTCSeconds());

  return `${y}-${m}-${dayStr}T${h}:${min}:${s}+07:00`;
}

/**
 * Memvalidasi apakah string merupakan format tanggal kalender valid (YYYY-MM-DD).
 * Memeriksa keabsahan jumlah hari sesuai bulan dan tahun kabisat (leap year).
 */
export function isValidCalendarDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }

  const [yStr, mStr, dStr] = dateStr.split('-');
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  const day = parseInt(dStr, 10);

  if (month < 1 || month > 12) {
    return false;
  }

  // Jumlah hari per bulan (memperhitungkan tahun kabisat untuk Februari)
  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  return day >= 1 && day <= daysInMonth[month - 1];
}

/**
 * Validasi rentang tanggal half-open [start, end)
 */
export function validateDateRange(
  startDateIso: string,
  endDateIso: string
): { isValid: boolean; error?: string } {
  if (!startDateIso || !endDateIso) {
    return { isValid: false, error: 'startDate dan endDate wajib diisi.' };
  }

  const startTime = new Date(startDateIso).getTime();
  const endTime = new Date(endDateIso).getTime();

  if (Number.isNaN(startTime) || Number.isNaN(endTime)) {
    return { isValid: false, error: 'Format timestamp ISO 8601 tidak valid.' };
  }

  if (startTime >= endTime) {
    return {
      isValid: false,
      error: 'startDate harus mendahului endDate pada interval half-open [start, end).',
    };
  }

  return { isValid: true };
}

/**
 * Periode: Hari Ini (WIB)
 * Interval: [Hari Ini 00:00:00+07:00, Besok 00:00:00+07:00)
 */
export function getTodayRange(referenceDate: Date = new Date()): DashboardDateRange {
  const { year, month, day } = getWibCalendarDate(referenceDate);
  const monthIndex = month - 1;

  const startDate = formatWibIso(year, monthIndex, day, 0, 0, 0);
  const endDate = formatWibIso(year, monthIndex, day + 1, 0, 0, 0);

  return {
    startDate,
    endDate,
    period: 'today',
    label: 'Hari Ini',
  };
}

/**
 * Periode: Kemarin (WIB)
 * Interval: [Kemarin 00:00:00+07:00, Hari Ini 00:00:00+07:00)
 */
export function getYesterdayRange(referenceDate: Date = new Date()): DashboardDateRange {
  const { year, month, day } = getWibCalendarDate(referenceDate);
  const monthIndex = month - 1;

  const startDate = formatWibIso(year, monthIndex, day - 1, 0, 0, 0);
  const endDate = formatWibIso(year, monthIndex, day, 0, 0, 0);

  return {
    startDate,
    endDate,
    period: 'yesterday',
    label: 'Kemarin',
  };
}

/**
 * Periode: Tujuh Hari Terakhir (WIB)
 *
 * KETETAPAN EKSPLISIT:
 * 7 hari kalender penuh TERMASUK hari ini.
 * Interval: [(Hari Ini - 6 hari) 00:00:00+07:00, (Hari Ini + 1 hari) 00:00:00+07:00)
 * Contoh jika hari ini 30 Okt: mencakup 24, 25, 26, 27, 28, 29, 30 Okt (total 7 hari kalender).
 */
export function getLast7DaysRange(referenceDate: Date = new Date()): DashboardDateRange {
  const { year, month, day } = getWibCalendarDate(referenceDate);
  const monthIndex = month - 1;

  // 7 hari kalender termasuk hari ini: dimulai dari (day - 6) sampai akhir hari ini (day + 1 00:00:00)
  const startDate = formatWibIso(year, monthIndex, day - 6, 0, 0, 0);
  const endDate = formatWibIso(year, monthIndex, day + 1, 0, 0, 0);

  return {
    startDate,
    endDate,
    period: 'last_7_days',
    label: '7 Hari Terakhir',
  };
}

/**
 * Periode: 30 Hari Terakhir (WIB)
 * 30 hari kalender penuh TERMASUK hari ini.
 * Interval: [(Hari Ini - 29 hari) 00:00:00+07:00, (Hari Ini + 1 hari) 00:00:00+07:00)
 */
export function getLast30DaysRange(referenceDate: Date = new Date()): DashboardDateRange {
  const { year, month, day } = getWibCalendarDate(referenceDate);
  const monthIndex = month - 1;

  const startDate = formatWibIso(year, monthIndex, day - 29, 0, 0, 0);
  const endDate = formatWibIso(year, monthIndex, day + 1, 0, 0, 0);

  return {
    startDate,
    endDate,
    period: 'last_30_days',
    label: '30 Hari Terakhir',
  };
}

/**
 * Periode: Bulan Ini (WIB)
 * Interval: [Tanggal 1 bulan ini 00:00:00+07:00, Tanggal 1 bulan berikutnya 00:00:00+07:00)
 * Menangani pergantian bulan dan tahun (misal: Desember -> Januari tahun berikutnya).
 */
export function getThisMonthRange(referenceDate: Date = new Date()): DashboardDateRange {
  const { year, month } = getWibCalendarDate(referenceDate);
  const monthIndex = month - 1;

  const startDate = formatWibIso(year, monthIndex, 1, 0, 0, 0);
  const endDate = formatWibIso(year, monthIndex + 1, 1, 0, 0, 0);

  return {
    startDate,
    endDate,
    period: 'this_month',
    label: 'Bulan Ini',
  };
}

/**
 * Periode: Rentang Tanggal Kustom (WIB)
 * Parameter:
 * - startDateStr: format 'YYYY-MM-DD'
 * - endDateStr: format 'YYYY-MM-DD'
 *
 * Interval half-open [start, end) mencakup seluruh hari pada endDateStr:
 * start = startDateStr 00:00:00+07:00
 * end = (endDateStr + 1 hari) 00:00:00+07:00
 */
export function getCustomDateRange(
  startDateStr: string,
  endDateStr: string
): DashboardDateRange {
  if (!isValidCalendarDateString(startDateStr)) {
    throw new Error(
      `Format tanggal awal tidak valid: '${startDateStr}'. Gunakan format YYYY-MM-DD dengan tanggal kalender yang valid.`
    );
  }

  if (!isValidCalendarDateString(endDateStr)) {
    throw new Error(
      `Format tanggal akhir tidak valid: '${endDateStr}'. Gunakan format YYYY-MM-DD dengan tanggal kalender yang valid.`
    );
  }

  const [startYear, startMonth, startDay] = startDateStr.split('-').map((v) => parseInt(v, 10));
  const [endYear, endMonth, endDay] = endDateStr.split('-').map((v) => parseInt(v, 10));

  // Validasi urutan kalender
  if (startDateStr > endDateStr) {
    throw new Error(
      `Rentang tanggal tidak valid: tanggal awal (${startDateStr}) tidak boleh melebihi tanggal akhir (${endDateStr}).`
    );
  }

  const startDate = formatWibIso(startYear, startMonth - 1, startDay, 0, 0, 0);
  // end adalah awal hari berikutnya agar seluruh transaksi pada endDay tercakup dalam [start, end)
  const endDate = formatWibIso(endYear, endMonth - 1, endDay + 1, 0, 0, 0);

  return {
    startDate,
    endDate,
    period: 'custom',
    label: `Kustom: ${startDateStr} s/d ${endDateStr}`,
  };
}

