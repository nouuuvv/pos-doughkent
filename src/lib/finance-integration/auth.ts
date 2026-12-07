import crypto from 'node:crypto';
import {
  buildApiKeyErrorHint,
  hashApiKey,
  type ApiKeyAuthFailureReason,
} from './api-keys.ts';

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

export interface ManagedKeyAuthCheckResult {
  ok: boolean;
  key_id?: string | null;
  key_name?: string | null;
  rate_limit?: number | null;
  expires_at?: string | null;
  reason?: ApiKeyAuthFailureReason | null;
}

export interface ValidateApiKeyOptions {
  scope: string;
  ip: string | null;
  authenticateManagedKey?: (
    keyHash: string,
    ip: string | null,
    scope: string
  ) => Promise<ManagedKeyAuthCheckResult>;
  isLegacyKeyEnabled?: () => Promise<boolean>;
}

export interface ValidateApiKeyResult {
  isValid: boolean;
  keyId: string | null;
  keyName: string | null;
  isLegacy?: boolean;
  rateLimitPerMin: number;
  statusCode?: number;
  errorCode?: 'UNAUTHORIZED' | 'FORBIDDEN' | 'INTERNAL_SERVER_ERROR';
  errorMessage?: string;
  hint?: string;
}

/**
 * Validates Bearer API Key against managed `api_keys` (via SHA-256 hash) first,
 * falling back to legacy env key (`FINANCE_INTEGRATION_API_KEY` / `_PREVIOUS`)
 * only when `integration_legacy_key_enabled` is true.
 */
export async function validateApiKey(
  authHeader: string | null | undefined,
  options: ValidateApiKeyOptions
): Promise<ValidateApiKeyResult> {
  if (!authHeader) {
    const err = buildApiKeyErrorHint('missing_header');
    return {
      isValid: false,
      keyId: null,
      keyName: null,
      rateLimitPerMin: 60,
      statusCode: err.statusCode,
      errorCode: err.errorCode as 'UNAUTHORIZED',
      errorMessage: err.message,
      hint: err.hint,
    };
  }

  if (!authHeader.startsWith('Bearer ')) {
    const err = buildApiKeyErrorHint('malformed_header');
    return {
      isValid: false,
      keyId: null,
      keyName: null,
      rateLimitPerMin: 60,
      statusCode: err.statusCode,
      errorCode: err.errorCode as 'UNAUTHORIZED',
      errorMessage: err.message,
      hint: err.hint,
    };
  }

  const providedToken = authHeader.slice(7).trim();
  if (!providedToken) {
    const err = buildApiKeyErrorHint('malformed_header');
    return {
      isValid: false,
      keyId: null,
      keyName: null,
      rateLimitPerMin: 60,
      statusCode: err.statusCode,
      errorCode: err.errorCode as 'UNAUTHORIZED',
      errorMessage: 'Token integrasi tidak boleh kosong.',
      hint: err.hint,
    };
  }

  const keyHash = hashApiKey(providedToken);

  if (options.authenticateManagedKey) {
    const managed = await options.authenticateManagedKey(keyHash, options.ip, options.scope);
    if (managed.ok) {
      return {
        isValid: true,
        keyId: managed.key_id ?? null,
        keyName: managed.key_name ?? null,
        isLegacy: false,
        rateLimitPerMin: managed.rate_limit ?? 60,
      };
    }

    if (managed.reason && managed.reason !== 'not_found') {
      const err = buildApiKeyErrorHint(managed.reason, {
        expiresAt: managed.expires_at,
        requiredScope: options.scope,
      });
      return {
        isValid: false,
        keyId: managed.key_id ?? null,
        keyName: null,
        rateLimitPerMin: 60,
        statusCode: err.statusCode,
        errorCode: err.errorCode as 'UNAUTHORIZED' | 'FORBIDDEN',
        errorMessage: err.message,
        hint: err.hint,
      };
    }
  }

  // Fallback to legacy env key if enabled
  const legacyEnabled = options.isLegacyKeyEnabled ? await options.isLegacyKeyEnabled() : true;
  if (legacyEnabled) {
    const activeKey = process.env.FINANCE_INTEGRATION_API_KEY;
    const previousKey = process.env.FINANCE_INTEGRATION_API_KEY_PREVIOUS;
    if (
      (activeKey && safeTokenCompare(providedToken, activeKey)) ||
      (previousKey && safeTokenCompare(providedToken, previousKey))
    ) {
      return {
        isValid: true,
        keyId: null,
        keyName: 'Kunci lama (env)',
        isLegacy: true,
        rateLimitPerMin: 60,
      };
    }
  }

  const err = buildApiKeyErrorHint('not_found');
  return {
    isValid: false,
    keyId: null,
    keyName: null,
    rateLimitPerMin: 60,
    statusCode: err.statusCode,
    errorCode: err.errorCode as 'UNAUTHORIZED',
    errorMessage: err.message,
    hint: err.hint,
  };
}
