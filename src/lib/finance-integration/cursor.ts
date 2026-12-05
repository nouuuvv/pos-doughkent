import crypto from 'node:crypto';
import type { FinanceCursorPayload } from './types.ts';
import { safeTokenCompare } from './auth.ts';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Payload kursor internal bertanda tangan yang mengikat parameter query (Cursor Query Binding).
 */
export interface BoundCursorPayload extends FinanceCursorPayload {
  from: string; // Batas awal interval transaksi saat kursor dibentuk
  to: string; // Batas akhir interval transaksi saat kursor dibentuk
  pm: string; // Filter payment_method saat kursor dibentuk ('ALL', 'TUNAI', 'QRIS', dll.)
}

export interface CursorExpectedContext {
  from?: string;
  to?: string;
  payment_method?: string;
}

function getCursorSecret(customSecret?: string): string {
  const secret = customSecret || process.env.FINANCE_INTEGRATION_CURSOR_SECRET;
  if (!secret) {
    throw new Error('FINANCE_INTEGRATION_CURSOR_SECRET belum dikonfigurasi di server.');
  }
  return secret;
}

/**
 * Membuat kursor bertanda tangan HMAC-SHA256 (Base64URL encoded)
 * Mengikat tuple keyset (t, id) beserta parameter kueri (from, to, pm).
 * Format: Base64URL(JSON.stringify({ t, id, from, to, pm })) + "." + Base64URL(HMAC_SHA256(payload, secret))
 */
export function createSignedCursor(
  payload: BoundCursorPayload,
  customSecret?: string
): string {
  if (
    !payload ||
    !payload.t ||
    !payload.id ||
    !payload.from ||
    !payload.to ||
    !payload.pm
  ) {
    throw new Error(
      'Payload kursor tidak valid: properti t, id, from, to, dan pm wajib disertakan.'
    );
  }

  const secret = getCursorSecret(customSecret);
  const jsonStr = JSON.stringify({
    t: payload.t,
    id: payload.id,
    from: payload.from,
    to: payload.to,
    pm: payload.pm,
  });
  const encodedPayload = Buffer.from(jsonStr, 'utf8').toString('base64url');

  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  return `${encodedPayload}.${signature}`;
}

export interface CursorVerifyResult {
  isValid: boolean;
  payload?: BoundCursorPayload;
  errorMessage?: string;
}

/**
 * Memverifikasi dan mendekode kursor bertanda tangan.
 * Mencegah pemalsuan, modifikasi payload, dan penggunaan kursor lintas filter yang berbeda.
 */
export function verifySignedCursor(
  cursorStr: string,
  customSecret?: string,
  expectedContext?: CursorExpectedContext
): CursorVerifyResult {
  if (!cursorStr || typeof cursorStr !== 'string') {
    return {
      isValid: false,
      errorMessage: 'Kursor kosong atau bertipe tidak valid.',
    };
  }

  const parts = cursorStr.split('.');
  if (parts.length !== 2) {
    return {
      isValid: false,
      errorMessage: 'Format token kursor tidak valid (harus terdiri dari payload dan signature terpisah titik).',
    };
  }

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    return {
      isValid: false,
      errorMessage: 'Bagian payload atau signature kursor tidak boleh kosong.',
    };
  }

  let secret: string;
  try {
    secret = getCursorSecret(customSecret);
  } catch (err: unknown) {
    return {
      isValid: false,
      errorMessage: err instanceof Error ? err.message : 'Secret kursor tidak tersedia.',
    };
  }

  // Hitung HMAC yang diharapkan
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  // Verifikasi secara timing-safe
  if (!safeTokenCompare(providedSignature, expectedSignature)) {
    return {
      isValid: false,
      errorMessage: 'Tanda tangan HMAC kursor tidak cocok atau kursor telah dimanipulasi.',
    };
  }

  // Parse payload JSON
  let rawJson: string;
  try {
    rawJson = Buffer.from(encodedPayload, 'base64url').toString('utf8');
  } catch {
    return {
      isValid: false,
      errorMessage: 'Gagal mendecode payload base64url kursor.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      isValid: false,
      errorMessage: 'Payload kursor bukan JSON yang valid.',
    };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return {
      isValid: false,
      errorMessage: 'Struktur payload kursor bukan objek.',
    };
  }

  const candidate = parsed as Record<string, unknown>;
  const t = candidate.t;
  const id = candidate.id;
  const from = candidate.from;
  const to = candidate.to;
  const pm = candidate.pm;

  if (typeof t !== 'string' || !t.trim()) {
    return {
      isValid: false,
      errorMessage: "Field 't' pada kursor harus berupa string timestamp non-kosong.",
    };
  }

  if (typeof id !== 'string' || !UUID_REGEX.test(id)) {
    return {
      isValid: false,
      errorMessage: "Field 'id' pada kursor harus berupa format UUID yang valid.",
    };
  }

  const parsedTime = Date.parse(t);
  if (Number.isNaN(parsedTime)) {
    return {
      isValid: false,
      errorMessage: "Field 't' pada kursor bukan format timestamp yang valid.",
    };
  }

  // Validasi keberadaan metadata query binding
  if (
    typeof from !== 'string' ||
    typeof to !== 'string' ||
    typeof pm !== 'string' ||
    !from.trim() ||
    !to.trim() ||
    !pm.trim()
  ) {
    return {
      isValid: false,
      errorMessage: "Payload kursor tidak memiliki metadata query binding ('from', 'to', 'pm') yang lengkap.",
    };
  }

  // Jika expectedContext disertakan, validasi kesesuaian parameter query
  if (expectedContext) {
    if (expectedContext.from && from !== expectedContext.from) {
      return {
        isValid: false,
        errorMessage: "Kursor tidak cocok dengan parameter query: parameter 'from' berbeda.",
      };
    }
    if (expectedContext.to && to !== expectedContext.to) {
      return {
        isValid: false,
        errorMessage: "Kursor tidak cocok dengan parameter query: parameter 'to' berbeda.",
      };
    }
    if (expectedContext.payment_method && pm !== expectedContext.payment_method) {
      return {
        isValid: false,
        errorMessage: "Kursor tidak cocok dengan parameter query: parameter 'payment_method' berbeda.",
      };
    }
  }

  return {
    isValid: true,
    payload: {
      t,
      id,
      from,
      to,
      pm,
    },
  };
}
