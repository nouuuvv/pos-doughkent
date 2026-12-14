import crypto from 'node:crypto';

export const API_KEY_SCOPES = [
  { key: 'revenue:read', label: 'Baca transaksi lunas' },
] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number]['key'];

export const ALLOWED_API_KEY_SCOPES: readonly string[] = API_KEY_SCOPES.map((s) => s.key);

export const API_KEY_PREFIX = 'pos_live_';

export function generateApiKey(): {
  plaintext: string;
  prefix: string;
  hash: string;
} {
  const randomPart = crypto.randomBytes(32).toString('base64url');
  const plaintext = `${API_KEY_PREFIX}${randomPart}`;
  return {
    plaintext,
    prefix: plaintext.slice(0, 12),
    hash: hashApiKey(plaintext),
  };
}

export function hashApiKey(plaintext: string): string {
  return crypto.createHash('sha256').update(plaintext).digest('hex');
}

export type ApiKeyAuthFailureReason =
  | 'missing_header'
  | 'malformed_header'
  | 'not_found'
  | 'suspended'
  | 'revoked'
  | 'expired'
  | 'ip_not_allowed'
  | 'insufficient_scope';

export function buildApiKeyErrorHint(
  reason: ApiKeyAuthFailureReason,
  options?: { expiresAt?: string | null; requiredScope?: string }
): { statusCode: number; errorCode: string; message: string; hint: string } {
  switch (reason) {
    case 'missing_header':
    case 'malformed_header':
      return {
        statusCode: 401,
        errorCode: 'UNAUTHORIZED',
        message: "Format header Authorization tidak valid. Gunakan 'Bearer <token>'.",
        hint: 'Tambahkan header: Authorization: Bearer <kunci_api>',
      };
    case 'expired': {
      const dateStr = options?.expiresAt
        ? new Date(options.expiresAt).toLocaleDateString('id-ID', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            timeZone: 'Asia/Jakarta',
          })
        : 'sebelumnya';
      return {
        statusCode: 401,
        errorCode: 'UNAUTHORIZED',
        message: 'Kunci API sudah kedaluwarsa.',
        hint: `Kunci kedaluwarsa pada ${dateStr}. Minta kunci baru ke admin POS.`,
      };
    }
    case 'suspended':
      return {
        statusCode: 403,
        errorCode: 'FORBIDDEN',
        message: 'Kunci API sedang dikunci sementara.',
        hint: 'Hubungi admin POS untuk mengaktifkan kembali kunci ini di Pengaturan > Integrasi.',
      };
    case 'revoked':
      return {
        statusCode: 401,
        errorCode: 'UNAUTHORIZED',
        message: 'Kunci API sudah dicabut.',
        hint: 'Kunci ini tidak dapat digunakan lagi. Minta kunci baru ke admin POS.',
      };
    case 'ip_not_allowed':
      return {
        statusCode: 403,
        errorCode: 'FORBIDDEN',
        message: 'Alamat IP tidak diizinkan untuk kunci API ini.',
        hint: 'Pastikan request berasal dari IP server yang terdaftar di daftar izin kunci API.',
      };
    case 'insufficient_scope':
      return {
        statusCode: 403,
        errorCode: 'FORBIDDEN',
        message: 'Kunci API tidak memiliki izin (scope) yang diperlukan.',
        hint: `Endpoint ini membutuhkan scope '${options?.requiredScope || 'revenue:read'}'.`,
      };
    case 'not_found':
    default:
      return {
        statusCode: 401,
        errorCode: 'UNAUTHORIZED',
        message: 'Kredensial integrasi tidak valid.',
        hint: 'Periksa kembali kunci API pada header Authorization: Bearer <kunci_api>.',
      };
  }
}

export function renderFriendlyHtmlAuthError(docsUrl: string, hint: string, requestId: string): string {
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="robots" content="noindex,nofollow" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Endpoint Membutuhkan Kunci API</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#f8f8f6;color:#1c1f1d;margin:0;padding:24px;display:flex;min-height:100dvh;align-items:center;justify-content:center}
    main{max-width:460px;background:#fff;border:1px solid #e5e7e4;border-radius:12px;padding:24px;box-shadow:0 2px 8px rgba(0,0,0,.04)}
    h1{font-size:18px;margin:0 0 8px}
    p{font-size:14px;color:#525854;line-height:1.5;margin:0 0 16px}
    a{display:inline-block;background:#2e2c29;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-size:14px;font-weight:600}
    .meta{margin-top:16px;font-size:12px;color:#727874;font-family:monospace}
  </style>
</head>
<body>
  <main>
    <h1>Endpoint ini membutuhkan kunci API</h1>
    <p>${hint}</p>
    <a href="${docsUrl}">Baca Panduan Developer</a>
    <div class="meta">Request ID: ${requestId}</div>
  </main>
</body>
</html>`;
}
