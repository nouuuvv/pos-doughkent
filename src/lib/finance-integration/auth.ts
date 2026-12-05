import crypto from 'node:crypto';

/**
 * Membandingkan dua token string secara constant-time menggunakan pola Double-Hash SHA-256.
 *
 * Mencegah:
 * 1. Timing attack akibat perbandingan karakter demi karakter.
 * 2. RangeError fatal di Node.js akibat perbandingan buffer dengan panjang berbeda pada crypto.timingSafeEqual.
 */
export function safeTokenCompare(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const hashA = crypto.createHash('sha256').update(provided).digest();
  const hashB = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export interface AuthValidationResult {
  isValid: boolean;
  statusCode?: number;
  errorCode?: 'UNAUTHORIZED' | 'INTERNAL_SERVER_ERROR';
  errorMessage?: string;
}

/**
 * Memvalidasi Bearer API Key dari HTTP Authorization Header.
 * Mendukung rotasi kunci melalui dua environment variable:
 * - FINANCE_INTEGRATION_API_KEY (kunci aktif)
 * - FINANCE_INTEGRATION_API_KEY_PREVIOUS (kunci transisi / grace period)
 */
export function validateFinanceApiKey(authHeader: string | null | undefined): AuthValidationResult {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      isValid: false,
      statusCode: 401,
      errorCode: 'UNAUTHORIZED',
      errorMessage: "Format header Authorization tidak valid. Gunakan 'Bearer <token>'.",
    };
  }

  const providedToken = authHeader.slice(7).trim();
  if (!providedToken) {
    return {
      isValid: false,
      statusCode: 401,
      errorCode: 'UNAUTHORIZED',
      errorMessage: 'Token integrasi tidak boleh kosong.',
    };
  }

  const activeKey = process.env.FINANCE_INTEGRATION_API_KEY;
  const previousKey = process.env.FINANCE_INTEGRATION_API_KEY_PREVIOUS;

  if (!activeKey && !previousKey) {
    console.error('[Finance Auth] Kredensial FINANCE_INTEGRATION_API_KEY belum dikonfigurasi di server.');
    return {
      isValid: false,
      statusCode: 500,
      errorCode: 'INTERNAL_SERVER_ERROR',
      errorMessage: 'Konfigurasi autentikasi integrasi server belum lengkap.',
    };
  }

  // 1. Verifikasi dengan kunci aktif
  if (activeKey && safeTokenCompare(providedToken, activeKey)) {
    return { isValid: true };
  }

  // 2. Verifikasi dengan kunci transisi (jika dikonfigurasi)
  if (previousKey && safeTokenCompare(providedToken, previousKey)) {
    return { isValid: true };
  }

  // Tolak kredensial yang tidak cocok
  return {
    isValid: false,
    statusCode: 401,
    errorCode: 'UNAUTHORIZED',
    errorMessage: 'Kredensial integrasi tidak valid.',
  };
}
