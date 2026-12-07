import crypto from 'node:crypto';

/**
 * Rate Limiter untuk Finance Revenue Integration
 *
 * Sesuai Kontrak v1.2.0:
 * - Batas maksimal: 60 requests per menit per kredensial / IP.
 * - Header yang dihasilkan:
 *   - X-RateLimit-Limit: 60
 *   - X-RateLimit-Remaining: jumlah kuota tersisa
 *   - X-RateLimit-Reset: epoch timestamp (detik) saat window direset
 *   - Retry-After: detik tunggu sebelum mencoba kembali (jika kuota habis)
 *
 * CATATAN ARSITEKTUR & MULTI-INSTANCE:
 * - Implementasi saat ini menggunakan in-memory sliding-window log per Node.js process.
 * - Pada deployment serverless multi-instance atau cluster horizontally-scaled (misal Vercel / Kubernetes pods),
 *   state in-memory tidak terbagi antarnode.
 * - Untuk lingkungan produksi multi-instance yang ketat, rate limiting sebaiknya didelegasikan ke:
 *   1. Edge Gateway / Reverse Proxy / Cloudflare WAF, ATAU
 *   2. Distributed key-value store tersentralisasi seperti Upstash Redis / Redis cluster.
 */

export interface RateLimitResult {
  isAllowed: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
  retryAfterSeconds: number;
  headers: Record<string, string>;
}

interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
}

const DEFAULT_CONFIG: RateLimitConfig = {
  maxRequests: 60,
  windowMs: 60 * 1000, // 60 detik
};

let currentConfig: RateLimitConfig = { ...DEFAULT_CONFIG };

// Map untuk melacak timestamps per key: key -> Array of timestamps (ms)
const requestLog = new Map<string, number[]>();

export function resetRateLimiter(): void {
  requestLog.clear();
  currentConfig = { ...DEFAULT_CONFIG };
}

// Pembersihan berkala memori setiap 5 menit
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
let lastCleanup = Date.now();

function cleanupExpiredEntries(now: number, windowMs: number) {
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;

  for (const [key, timestamps] of requestLog.entries()) {
    const valid = timestamps.filter((t) => now - t < windowMs);
    if (valid.length === 0) {
      requestLog.delete(key);
    } else {
      requestLog.set(key, valid);
    }
  }
}

/**
 * Menghasilkan identifier stabil untuk rate limiter.
 * Menggunakan SHA-256 digest dari auth token atau fallback IP agar tidak membocorkan kredensial.
 */
export function generateRateLimitKey(identifier: string): string {
  return crypto.createHash('sha256').update(identifier).digest('hex').slice(0, 16);
}

/**
 * Memeriksa apakah request memenuhi batas rate limit.
 */
export function checkRateLimit(
  key: string,
  nowOrOptions: number | { now?: number; maxRequests?: number } = Date.now()
): RateLimitResult {
  const now = typeof nowOrOptions === 'number' ? nowOrOptions : (nowOrOptions.now ?? Date.now());
  const maxRequests =
    typeof nowOrOptions === 'object' && typeof nowOrOptions.maxRequests === 'number'
      ? nowOrOptions.maxRequests
      : currentConfig.maxRequests;
  const { windowMs } = currentConfig;
  cleanupExpiredEntries(now, windowMs);

  const windowStart = now - windowMs;
  const history = requestLog.get(key) || [];
  const validHistory = history.filter((t) => t > windowStart);

  if (validHistory.length >= maxRequests) {
    // Kuota habis
    const oldestTimestamp = validHistory[0];
    const resetMs = oldestTimestamp + windowMs;
    const resetSeconds = Math.ceil(resetMs / 1000);
    const retryAfterSeconds = Math.max(1, Math.ceil((resetMs - now) / 1000));

    requestLog.set(key, validHistory);

    return {
      isAllowed: false,
      limit: maxRequests,
      remaining: 0,
      resetSeconds,
      retryAfterSeconds,
      headers: {
        'X-RateLimit-Limit': String(maxRequests),
        'X-RateLimit-Remaining': '0',
        'X-RateLimit-Reset': String(resetSeconds),
        'Retry-After': String(retryAfterSeconds),
      },
    };
  }

  // Request diizinkan: tambahkan timestamp sekarang
  validHistory.push(now);
  requestLog.set(key, validHistory);

  const remaining = Math.max(0, maxRequests - validHistory.length);
  const oldestTimestamp = validHistory[0];
  const resetSeconds = Math.ceil((oldestTimestamp + windowMs) / 1000);

  return {
    isAllowed: true,
    limit: maxRequests,
    remaining,
    resetSeconds,
    retryAfterSeconds: 0,
    headers: {
      'X-RateLimit-Limit': String(maxRequests),
      'X-RateLimit-Remaining': String(remaining),
      'X-RateLimit-Reset': String(resetSeconds),
    },
  };
}

/**
 * Reset seluruh in-memory rate limiter log (khusus pengujian).
 */
export function resetRateLimiterForTesting(): void {
  requestLog.clear();
  currentConfig = { ...DEFAULT_CONFIG };
  lastCleanup = Date.now();
}

/**
 * Mengubah konfigurasi rate limiter sementara (khusus pengujian batas).
 */
export function setRateLimitConfigForTesting(maxRequests: number, windowMs: number): void {
  currentConfig = { maxRequests, windowMs };
}
