import { getWibCalendarDate, formatWibIso } from '../utils/dashboard-date.ts';
import { verifySignedCursor } from './cursor.ts';
import type {
  FinanceCursorPayload,
  FinancePaymentMethod,
  ValidatedFinanceQueryParams,
} from './types.ts';

const VALID_PAYMENT_METHODS: Set<FinancePaymentMethod> = new Set([
  'ALL',
  'TUNAI',
  'QRIS',
  'TRANSFER',
  'LAINNYA',
  'SPLIT',
]);

const MAX_SANITY_RANGE_DAYS = 365 * 5 + 2; // 5 years (incl. leap days)
const MAX_SANITY_RANGE_MS = MAX_SANITY_RANGE_DAYS * 24 * 60 * 60 * 1000;

export interface FinanceErrorDetail {
  field: string;
  received: string;
  expected: string;
  example: string;
}

export interface RawFinanceQueryParams {
  from?: string | null;
  to?: string | null;
  limit?: string | null;
  cursor?: string | null;
  payment_method?: string | null;
}

export type QueryValidationResult =
  | {
      isValid: true;
      data: ValidatedFinanceQueryParams;
    }
  | {
      isValid: false;
      errorCode: 'INVALID_PARAMETER' | 'INVALID_CURSOR';
      errorMessage: string;
      errorHint: string;
      errorDetails: FinanceErrorDetail[];
    };

function trimReceived(val: string | null | undefined): string {
  return (val ?? '').trim().slice(0, 64);
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

/**
 * Menghasilkan rentang tanggal default WIB:
 * from: Awal hari ini pukul 00:00:00+07:00
 * to: Awal hari esok pukul 00:00:00+07:00
 */
export function getDefaultDateRangeWib(referenceDate: Date = new Date()): {
  defaultFrom: string;
  defaultTo: string;
} {
  const wib = getWibCalendarDate(referenceDate);
  const defaultFrom = formatWibIso(wib.year, wib.month - 1, wib.day, 0, 0, 0);
  const defaultTo = formatWibIso(wib.year, wib.month - 1, wib.day + 1, 0, 0, 0);
  return { defaultFrom, defaultTo };
}

/**
 * Normalisasi string query timestamp:
 * Jika client mengirimkan +07:00 tanpa URL encode (%2B), parser URL mengubah '+' menjadi spasi ' '.
 * Fungsi ini mengembalikan spasi pada offset zona waktu kembali menjadi '+'.
 */
export function normalizeIsoDateParam(str: string): string {
  const trimmed = str.trim();
  return trimmed.replace(/\s+(\d{2}(:?\d{2})?)$/, '+$1');
}

/**
 * Parses and resolves accepted ISO 8601 date/datetime inputs deterministically:
 * - YYYY-MM-DD => YYYY-MM-DDT00:00:00+07:00 (WIB), or start of next day when `inclusiveDateOnly: true`
 * - Datetime without offset => interpreted as WIB (+07:00), never server-local
 * - Datetime with explicit offset (Z, +07:00, +0700, +07) => preserved as normalized
 * - Rejects impossible calendar dates (e.g. 2026-02-30)
 */
export function resolveIsoDateParam(
  str: string,
  options?: { inclusiveDateOnly?: boolean }
): string | null {
  if (typeof str !== 'string' || !str.trim()) return null;
  const normalized = normalizeIsoDateParam(str);

  // 1. Date-only: YYYY-MM-DD
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const day = Number(dateOnly[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    if (options?.inclusiveDateOnly) {
      return formatWibIso(year, month - 1, day + 1, 0, 0, 0);
    }
    return `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}T00:00:00+07:00`;
  }

  // 2. Datetime with optional seconds, ms, and timezone offset
  const dtMatch =
    /^(\d{4})-(\d{2})-(\d{2})([T\s])(\d{2}):(\d{2})(?::(\d{2}))?(\.\d+)?(Z|[+-]\d{2}(?::?\d{2})?)?$/i.exec(
      normalized
    );
  if (!dtMatch) return null;

  const year = Number(dtMatch[1]);
  const month = Number(dtMatch[2]);
  const day = Number(dtMatch[3]);
  const hour = Number(dtMatch[5]);
  const minute = Number(dtMatch[6]);
  const second = dtMatch[7] !== undefined ? Number(dtMatch[7]) : 0;

  if (!isValidCalendarDate(year, month, day)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  const hasOffset = Boolean(dtMatch[9]);
  if (hasOffset) {
    const parsedMs = Date.parse(normalized);
    return Number.isNaN(parsedMs) ? null : normalized;
  }

  // Offset-less datetime: interpret deterministically as WIB (+07:00)
  const secStr = dtMatch[7] ?? '00';
  const msStr = dtMatch[8] ?? '';
  const resolved = `${dtMatch[1]}-${dtMatch[2]}-${dtMatch[3]}T${dtMatch[5]}:${dtMatch[6]}:${secStr}${msStr}+07:00`;
  const parsedMs = Date.parse(resolved);
  return Number.isNaN(parsedMs) ? null : resolved;
}

const DATE_HINT =
  'Gunakan format ISO 8601, mis. 2026-12-07 atau 2026-12-07T00:00:00+07:00 (tulis + sebagai %2B di URL, atau pakai Z).';

/**
 * Memvalidasi seluruh query parameter request Revenue API sesuai Kontrak v1.3.0.
 */
export function validateRevenueQueryParams(
  rawParams: RawFinanceQueryParams,
  referenceDate: Date = new Date()
): QueryValidationResult {
  const { defaultFrom, defaultTo } = getDefaultDateRangeWib(referenceDate);

  // 1. Validasi parameter 'from'
  let resolvedFrom = defaultFrom;
  if (rawParams.from !== undefined && rawParams.from !== null && rawParams.from.trim() !== '') {
    const rawFrom = rawParams.from.trim();
    const resolved = resolveIsoDateParam(rawFrom);
    if (!resolved) {
      const received = trimReceived(rawFrom);
      return {
        isValid: false,
        errorCode: 'INVALID_PARAMETER',
        errorMessage: `Parameter 'from' tidak dikenali: '${received}'.`,
        errorHint: DATE_HINT,
        errorDetails: [
          {
            field: 'from',
            received,
            expected: 'Tanggal YYYY-MM-DD atau timestamp ISO 8601 (WIB/UTC)',
            example: '2026-12-07 atau 2026-12-07T00:00:00+07:00',
          },
        ],
      };
    }
    resolvedFrom = resolved;
  }

  // 2. Validasi parameter 'to' (date-only YYYY-MM-DD bersifat inklusif -> awal hari berikutnya WIB)
  let resolvedTo = defaultTo;
  if (rawParams.to !== undefined && rawParams.to !== null && rawParams.to.trim() !== '') {
    const rawTo = rawParams.to.trim();
    const resolved = resolveIsoDateParam(rawTo, { inclusiveDateOnly: true });
    if (!resolved) {
      const received = trimReceived(rawTo);
      return {
        isValid: false,
        errorCode: 'INVALID_PARAMETER',
        errorMessage: `Parameter 'to' tidak dikenali: '${received}'.`,
        errorHint: DATE_HINT,
        errorDetails: [
          {
            field: 'to',
            received,
            expected: 'Tanggal YYYY-MM-DD atau timestamp ISO 8601 (WIB/UTC)',
            example: '2026-12-08 atau 2026-12-08T00:00:00+07:00',
          },
        ],
      };
    }
    resolvedTo = resolved;
  }

  // 3. Evaluasi Interval Half-Open [from, to)
  const fromMs = new Date(resolvedFrom).getTime();
  const toMs = new Date(resolvedTo).getTime();

  if (fromMs > toMs) {
    return {
      isValid: false,
      errorCode: 'INVALID_PARAMETER',
      errorMessage: "Parameter 'from' harus mendahului atau sama dengan parameter 'to'.",
      errorHint: "Pastikan tanggal 'from' lebih awal atau sama dengan 'to'.",
      errorDetails: [
        {
          field: 'from',
          received: trimReceived(rawParams.from ?? resolvedFrom),
          expected: `<= ${resolvedTo}`,
          example: 'from=2026-12-01&to=2026-12-07',
        },
      ],
    };
  }

  const isEmptyRange = fromMs === toMs;

  // 4. Validasi parameter 'cursor' (sebelum batasan 31 hari)
  let verifiedCursor: FinanceCursorPayload | null = null;
  if (rawParams.cursor !== undefined && rawParams.cursor !== null && rawParams.cursor.trim() !== '') {
    const cursorResult = verifySignedCursor(rawParams.cursor.trim());
    if (!cursorResult.isValid || !cursorResult.payload) {
      return {
        isValid: false,
        errorCode: 'INVALID_CURSOR',
        errorMessage:
          cursorResult.errorMessage ||
          "Parameter 'cursor' tidak valid, rusak, atau tanda tangan HMAC tidak cocok.",
        errorHint: "Gunakan nilai 'pagination.next_cursor' persis seperti yang diterima dari respons sebelumnya.",
        errorDetails: [
          {
            field: 'cursor',
            received: trimReceived(rawParams.cursor),
            expected: 'Signed cursor dari pagination.next_cursor',
            example: 'pagination.next_cursor',
          },
        ],
      };
    }
    verifiedCursor = cursorResult.payload;
  }

  // 5. Batas kewajaran rentang waktu maksimal 5 tahun (pagination keyset aman untuk rentang lebar)
  if (!isEmptyRange && toMs - fromMs > MAX_SANITY_RANGE_MS) {
    return {
      isValid: false,
      errorCode: 'INVALID_PARAMETER',
      errorMessage: 'Rentang waktu penarikan dibatasi maksimal 5 tahun.',
      errorHint: 'Persempit rentang from..to menjadi maksimal 5 tahun.',
      errorDetails: [
        {
          field: 'to',
          received: trimReceived(rawParams.to ?? resolvedTo),
          expected: 'Maksimal 5 tahun dari parameter from',
          example: 'from=2026-01-01&to=2026-12-31',
        },
      ],
    };
  }

  // 6. Validasi parameter 'limit' (Default 50, rentang 1..100)
  let resolvedLimit = 50;
  if (rawParams.limit !== undefined && rawParams.limit !== null && rawParams.limit.trim() !== '') {
    const limitStr = rawParams.limit.trim();
    if (!/^\d+$/.test(limitStr)) {
      return {
        isValid: false,
        errorCode: 'INVALID_PARAMETER',
        errorMessage: "Parameter 'limit' harus berupa bilangan bulat antara 1 dan 100.",
        errorHint: 'Masukkan angka bulat antara 1 hingga 100 untuk parameter limit.',
        errorDetails: [
          {
            field: 'limit',
            received: trimReceived(limitStr),
            expected: 'Bilangan bulat 1..100',
            example: '50',
          },
        ],
      };
    }
    resolvedLimit = parseInt(limitStr, 10);
    if (resolvedLimit < 1 || resolvedLimit > 100) {
      return {
        isValid: false,
        errorCode: 'INVALID_PARAMETER',
        errorMessage: "Parameter 'limit' harus berada dalam rentang 1 hingga 100.",
        errorHint: 'Gunakan nilai limit antara 1 hingga 100 (default 50).',
        errorDetails: [
          {
            field: 'limit',
            received: trimReceived(limitStr),
            expected: 'Bilangan bulat 1..100',
            example: '50',
          },
        ],
      };
    }
  }

  // 7. Validasi parameter 'payment_method'
  let resolvedMethod: FinancePaymentMethod = 'ALL';
  if (
    rawParams.payment_method !== undefined &&
    rawParams.payment_method !== null &&
    rawParams.payment_method.trim() !== ''
  ) {
    const upper = rawParams.payment_method.trim().toUpperCase() as FinancePaymentMethod;
    if (!VALID_PAYMENT_METHODS.has(upper)) {
      return {
        isValid: false,
        errorCode: 'INVALID_PARAMETER',
        errorMessage:
          "Parameter 'payment_method' tidak valid. Nilai yang didukung: ALL, TUNAI, QRIS, TRANSFER, LAINNYA, SPLIT.",
        errorHint: 'Pilih salah satu dari: ALL, TUNAI, QRIS, TRANSFER, LAINNYA, SPLIT.',
        errorDetails: [
          {
            field: 'payment_method',
            received: trimReceived(rawParams.payment_method),
            expected: 'ALL | TUNAI | QRIS | TRANSFER | LAINNYA | SPLIT',
            example: 'QRIS',
          },
        ],
      };
    }
    resolvedMethod = upper;
  }

  return {
    isValid: true,
    data: {
      from: resolvedFrom,
      to: resolvedTo,
      limit: resolvedLimit,
      cursor: verifiedCursor,
      payment_method: resolvedMethod,
      isEmptyRange,
    },
  };
}
