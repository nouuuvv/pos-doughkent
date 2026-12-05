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

const MAX_CALENDAR_DAYS_WITHOUT_CURSOR = 31;
const MAX_RANGE_MS_WITHOUT_CURSOR = MAX_CALENDAR_DAYS_WITHOUT_CURSOR * 24 * 60 * 60 * 1000;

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
    };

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
  // Cocokkan spasi yang diikuti offset 2 digit atau 2 digit:2 digit di akhir string (e.g. " 07:00" -> "+07:00")
  return trimmed.replace(/\s+(\d{2}(:?\d{2})?)$/, '+$1');
}

/**
 * Validasi ketat format ISO 8601 untuk string timestamp.
 */
function isValidIsoDateString(str: string): boolean {
  if (typeof str !== 'string' || !str.trim()) return false;
  const normalized = normalizeIsoDateParam(str);

  // Format ISO 8601 dengan komponen tanggal dan waktu
  if (!/^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}(:?\d{2})?)?$/i.test(normalized)) {
    return false;
  }
  const time = Date.parse(normalized);
  return !Number.isNaN(time);
}

/**
 * Memvalidasi seluruh query parameter request Revenue API sesuai Kontrak v1.2.0.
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
    if (!isValidIsoDateString(rawFrom)) {
      return {
        isValid: false,
        errorCode: 'INVALID_PARAMETER',
        errorMessage: "Parameter 'from' bukan format timestamp ISO 8601 yang valid.",
      };
    }
    resolvedFrom = normalizeIsoDateParam(rawFrom);
  }

  // 2. Validasi parameter 'to'
  let resolvedTo = defaultTo;
  if (rawParams.to !== undefined && rawParams.to !== null && rawParams.to.trim() !== '') {
    const rawTo = rawParams.to.trim();
    if (!isValidIsoDateString(rawTo)) {
      return {
        isValid: false,
        errorCode: 'INVALID_PARAMETER',
        errorMessage: "Parameter 'to' bukan format timestamp ISO 8601 yang valid.",
      };
    }
    resolvedTo = normalizeIsoDateParam(rawTo);
  }

  // 3. Evaluasi Interval Half-Open [from, to)
  const fromMs = new Date(resolvedFrom).getTime();
  const toMs = new Date(resolvedTo).getTime();

  if (fromMs > toMs) {
    return {
      isValid: false,
      errorCode: 'INVALID_PARAMETER',
      errorMessage: "Parameter 'from' harus mendahului atau sama dengan parameter 'to'.",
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
        errorMessage: cursorResult.errorMessage || "Parameter 'cursor' tidak valid, rusak, atau tanda tangan HMAC tidak cocok.",
      };
    }
    verifiedCursor = cursorResult.payload;
  }

  // 5. Validasi batas maksimal rentang waktu tanpa kursor (31 hari kalender)
  if (!verifiedCursor && !isEmptyRange && (toMs - fromMs > MAX_RANGE_MS_WITHOUT_CURSOR)) {
    return {
      isValid: false,
      errorCode: 'INVALID_PARAMETER',
      errorMessage: "Rentang waktu penarikan tanpa kursor dibatasi maksimal 31 hari kalender.",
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
      };
    }
    resolvedLimit = parseInt(limitStr, 10);
    if (resolvedLimit < 1 || resolvedLimit > 100) {
      return {
        isValid: false,
        errorCode: 'INVALID_PARAMETER',
        errorMessage: "Parameter 'limit' harus berada dalam rentang 1 hingga 100.",
      };
    }
  }

  // 7. Validasi parameter 'payment_method'
  let resolvedMethod: FinancePaymentMethod = 'ALL';
  if (rawParams.payment_method !== undefined && rawParams.payment_method !== null && rawParams.payment_method.trim() !== '') {
    const upper = rawParams.payment_method.trim().toUpperCase() as FinancePaymentMethod;
    if (!VALID_PAYMENT_METHODS.has(upper)) {
      return {
        isValid: false,
        errorCode: 'INVALID_PARAMETER',
        errorMessage: "Parameter 'payment_method' tidak valid. Nilai yang didukung: ALL, TUNAI, QRIS, TRANSFER, LAINNYA, SPLIT.",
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
