import crypto from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server.js';
import { getAdminClient } from '../../../../../lib/supabase/admin.ts';
import {
  validateApiKey,
  type ManagedKeyAuthCheckResult,
} from '../../../../../lib/finance-integration/auth.ts';
import {
  createSignedCursor,
  type BoundCursorPayload,
} from '../../../../../lib/finance-integration/cursor.ts';
import { createFinanceErrorResponse } from '../../../../../lib/finance-integration/errors.ts';
import {
  checkRateLimit,
  generateRateLimitKey,
} from '../../../../../lib/finance-integration/rate-limiter.ts';
import { validateRevenueQueryParams } from '../../../../../lib/finance-integration/validator.ts';
import type { FinanceRevenueResponse } from '../../../../../lib/finance-integration/types.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface RouteHandlerDependencies {
  // Opsi dependency injection khusus untuk pengujian terisolasi
  supabaseClient?: ReturnType<typeof getAdminClient>;
  authenticateManagedKey?: (
    keyHash: string,
    ip: string | null,
    scope: string
  ) => Promise<ManagedKeyAuthCheckResult>;
  isLegacyKeyEnabled?: () => Promise<boolean>;
  logRequest?: (entry: {
    keyId: string | null;
    path: string;
    statusCode: number;
    errorCode: string | null;
    errorDetail?: string | null;
    ip: string | null;
    durationMs: number;
    requestId: string;
  }) => Promise<void>;
}

/**
 * Core business handler untuk GET /api/integrations/finance/revenue
 * Note: In-memory rate limiter is per-process; in multi-instance serverless deployments
 * upgrade to Upstash/Redis for global per-key rate limiting.
 */
export async function handleRevenueGetRequest(
  request: NextRequest,
  dependencies: RouteHandlerDependencies = {}
): Promise<NextResponse> {
  const startedAt = Date.now();
  const requestId = crypto.randomUUID();
  const authHeader = request.headers.get('authorization');
  const acceptHeader = request.headers.get('accept');
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip')?.trim() ||
    null;

  const logEntry = async (
    keyId: string | null,
    statusCode: number,
    errorCode: string | null,
    errorDetail: string | null = null
  ) => {
    const durationMs = Math.max(0, Date.now() - startedAt);
    if (dependencies.logRequest) {
      await dependencies.logRequest({
        keyId,
        path: '/api/integrations/finance/revenue',
        statusCode,
        errorCode,
        errorDetail,
        ip: clientIp,
        durationMs,
        requestId,
      });
      return;
    }
    if (dependencies.supabaseClient) return;
    try {
      const admin = getAdminClient();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (admin.rpc as any)('log_api_request', {
        p_key_id: keyId,
        p_path: '/api/integrations/finance/revenue',
        p_status_code: statusCode,
        p_error_code: errorCode,
        p_ip: clientIp,
        p_duration_ms: durationMs,
        p_request_id: requestId,
        p_error_detail: errorDetail,
      });
    } catch {
      // Never block API response on logging error
    }
  };

  // 1. Autentikasi Managed API Key + Legacy Env Fallback
  const authResult = await validateApiKey(authHeader, {
    scope: 'revenue:read',
    ip: clientIp,
    authenticateManagedKey:
      dependencies.authenticateManagedKey ??
      (dependencies.supabaseClient
        ? undefined
        : async (keyHash, ip, scope) => {
            try {
              const admin = getAdminClient();
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const { data } = await (admin.rpc as any)('authenticate_api_key', {
                p_key_hash: keyHash,
                p_ip: ip,
                p_scope: scope,
              });
              return (data as ManagedKeyAuthCheckResult) ?? { ok: false, reason: 'not_found' };
            } catch {
              return { ok: false, reason: 'not_found' };
            }
          }),
    isLegacyKeyEnabled:
      dependencies.isLegacyKeyEnabled ??
      (dependencies.supabaseClient
        ? async () => true
        : async () => {
            try {
              const admin = getAdminClient();
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const { data } = await (admin.from('store_settings') as any)
                .select('integration_legacy_key_enabled')
                .limit(1)
                .maybeSingle();
              return data?.integration_legacy_key_enabled !== false;
            } catch {
              return true;
            }
          }),
  });

  if (!authResult.isValid) {
    const status = authResult.statusCode || 401;
    const errCode = authResult.errorCode || 'UNAUTHORIZED';
    await logEntry(authResult.keyId, status, errCode);
    return createFinanceErrorResponse(
      errCode,
      authResult.errorMessage || 'Autentikasi gagal.',
      status,
      undefined,
      { hint: authResult.hint, requestId, acceptHeader }
    );
  }

  // 2. Per-Key Rate Limiting
  const rateLimitIdentifier =
    authResult.keyId || authHeader || clientIp || 'default-client';
  const rateLimitKey = generateRateLimitKey(rateLimitIdentifier);
  const rateLimitResult = checkRateLimit(
    rateLimitKey,
    authResult.isLegacy ? undefined : { maxRequests: authResult.rateLimitPerMin }
  );

  if (!rateLimitResult.isAllowed) {
    await logEntry(authResult.keyId, 429, 'RATE_LIMIT_EXCEEDED');
    return createFinanceErrorResponse(
      'RATE_LIMIT_EXCEEDED',
      `Jumlah request melebihi batas ${authResult.rateLimitPerMin} request per menit. Silakan coba kembali sesaat lagi.`,
      429,
      rateLimitResult.headers,
      {
        hint: 'Kurangi frekuensi polling atau tunggu hingga header Retry-After berakhir.',
        requestId,
      }
    );
  }

  // 3. Validasi Query Parameters & Integritas Kursor
  const searchParams = request.nextUrl.searchParams;
  const rawParams = {
    from: searchParams.get('from'),
    to: searchParams.get('to'),
    limit: searchParams.get('limit'),
    cursor: searchParams.get('cursor'),
    payment_method: searchParams.get('payment_method'),
  };

  const validationResult = validateRevenueQueryParams(rawParams);
  if (!validationResult.isValid) {
    const sanitizedParams = JSON.stringify({
      from: rawParams.from?.slice(0, 64) ?? null,
      to: rawParams.to?.slice(0, 64) ?? null,
      limit: rawParams.limit?.slice(0, 16) ?? null,
      payment_method: rawParams.payment_method?.slice(0, 32) ?? null,
    });
    console.warn(
      `[Finance Revenue API] request_id=${requestId} 400 ${validationResult.errorCode} params=${sanitizedParams}`
    );
    await logEntry(authResult.keyId, 400, validationResult.errorCode, sanitizedParams);
    return createFinanceErrorResponse(
      validationResult.errorCode,
      validationResult.errorMessage,
      400,
      rateLimitResult.headers,
      {
        hint: validationResult.errorHint,
        details: validationResult.errorDetails,
        requestId,
      }
    );
  }

  const query = validationResult.data;

  // 3b. Validasi Ketat Cursor Query Binding (from, to, payment_method)
  if (query.cursor) {
    const boundCursor = query.cursor as unknown as Partial<BoundCursorPayload>;
    if (boundCursor.from && boundCursor.from !== query.from) {
      return createFinanceErrorResponse(
        'INVALID_CURSOR',
        "Parameter 'cursor' tidak valid: parameter 'from' berbeda dari kursor awal.",
        400,
        rateLimitResult.headers
      );
    }
    if (boundCursor.to && boundCursor.to !== query.to) {
      return createFinanceErrorResponse(
        'INVALID_CURSOR',
        "Parameter 'cursor' tidak valid: parameter 'to' berbeda dari kursor awal.",
        400,
        rateLimitResult.headers
      );
    }
    if (boundCursor.pm && boundCursor.pm !== query.payment_method) {
      return createFinanceErrorResponse(
        'INVALID_CURSOR',
        "Parameter 'cursor' tidak valid: parameter 'payment_method' berbeda dari kursor awal.",
        400,
        rateLimitResult.headers
      );
    }
    if (!boundCursor.from || !boundCursor.to || !boundCursor.pm) {
      return createFinanceErrorResponse(
        'INVALID_CURSOR',
        "Parameter 'cursor' tidak valid: metadata query binding tidak lengkap.",
        400,
        rateLimitResult.headers
      );
    }
  }

  // 4. Kasus Khusus: from == to menghasilkan array kosong seketika tanpa query database
  if (query.isEmptyRange) {
    const emptyResponse: FinanceRevenueResponse = {
      source_system: 'pos-puri-donuts',
      version: '1.2',
      generated_at: new Date().toISOString(),
      period: {
        from: query.from,
        to: query.to,
        timezone: 'Asia/Jakarta',
      },
      summary: {
        record_count: 0,
        total_gross_sales: 0,
        total_discount: 0,
        total_net_sales: 0,
        total_tax: 0,
        total_paid: 0,
      },
      data: [],
      pagination: {
        limit: query.limit,
        has_more: false,
        next_cursor: null,
      },
    };

    const headers = new Headers(rateLimitResult.headers);
    headers.set('Content-Type', 'application/json; charset=utf-8');

    return NextResponse.json(emptyResponse, {
      status: 200,
      headers,
    });
  }

  // 5. Inisialisasi Supabase Admin Client (service_role)
  let supabase;
  try {
    supabase = dependencies.supabaseClient || getAdminClient();
  } catch (err: unknown) {
    console.error(
      '[Finance Revenue API] Gagal menginisialisasi service-role client:',
      err instanceof Error ? err.message : String(err)
    );
    return createFinanceErrorResponse(
      'INTERNAL_SERVER_ERROR',
      'Terjadi kesalahan internal konfigurasi server.',
      500,
      rateLimitResult.headers
    );
  }

  // 6. Eksekusi Dedicated PostgreSQL RPC: public.get_finance_revenue_batch
  let rpcData: unknown;
  try {
    const { data, error } = await supabase.rpc('get_finance_revenue_batch', {
      p_from: query.from,
      p_to: query.to,
      p_limit: query.limit,
      p_cursor_created_at: query.cursor?.t ?? null,
      p_cursor_id: query.cursor?.id ?? null,
      p_payment_method: query.payment_method,
    });

    if (error) {
      console.error(
        `[Finance Revenue API] request_id=${requestId} Database RPC error:`,
        error.code,
        error.message
      );
      await logEntry(authResult.keyId, 500, 'INTERNAL_SERVER_ERROR');
      return createFinanceErrorResponse(
        'INTERNAL_SERVER_ERROR',
        'Gagal memproses penarikan data pendapatan dari basis data.',
        500,
        rateLimitResult.headers,
        {
          hint: 'Kesalahan di server POS. Sebutkan request_id ini ke admin POS.',
          requestId,
        }
      );
    }

    rpcData = data;
  } catch (err: unknown) {
    console.error(
      `[Finance Revenue API] request_id=${requestId} Eksekusi RPC gagal:`,
      err instanceof Error ? err.message : String(err)
    );
    await logEntry(authResult.keyId, 500, 'INTERNAL_SERVER_ERROR');
    return createFinanceErrorResponse(
      'INTERNAL_SERVER_ERROR',
      'Terjadi kegagalan komunikasi dengan basis data.',
      500,
      rateLimitResult.headers,
      {
        hint: 'Kesalahan di server POS. Sebutkan request_id ini ke admin POS.',
        requestId,
      }
    );
  }

  if (!rpcData || typeof rpcData !== 'object') {
    console.error('[Finance Revenue API] RPC response malformed atau null.');
    return createFinanceErrorResponse(
      'INTERNAL_SERVER_ERROR',
      'Data respons pendapatan dari basis data tidak valid.',
      500,
      rateLimitResult.headers
    );
  }

  // 7. Transformasi Response & Penandatanganan Kursor HMAC (dengan Query Binding)
  const rawResponse = rpcData as Record<string, unknown>;
  const rawPagination = (rawResponse.pagination as Record<string, unknown>) || {};

  const hasMore = Boolean(rawPagination.has_more);
  let nextCursor: string | null = null;

  if (hasMore && rawPagination.next_cursor_raw) {
    try {
      const rawCursor = rawPagination.next_cursor_raw as { t: string; id: string };
      nextCursor = createSignedCursor({
        t: rawCursor.t,
        id: rawCursor.id,
        from: query.from,
        to: query.to,
        pm: query.payment_method,
      });
    } catch (err: unknown) {
      console.error(
        '[Finance Revenue API] Gagal menandatangani kursor HMAC:',
        err instanceof Error ? err.message : String(err)
      );
      return createFinanceErrorResponse(
        'INTERNAL_SERVER_ERROR',
        'Gagal memproses kursor paginasi.',
        500,
        rateLimitResult.headers
      );
    }
  }

  // Bentuk payload publik final:
  // - Omit / hapus next_cursor_raw agar tidak bocor ke klien
  // - Ganti next_cursor dengan signed cursor HMAC
  const finalPagination = {
    limit: typeof rawPagination.limit === 'number' ? rawPagination.limit : query.limit,
    has_more: hasMore,
    next_cursor: nextCursor,
  };

  const finalResponse = {
    ...rawResponse,
    pagination: finalPagination,
  };

  // Pastikan field internal tidak ada di respons publik
  delete (finalResponse as Record<string, unknown>)._raw_created_at;
  delete (finalResponse as Record<string, unknown>)._raw_id;

  const responseHeaders = new Headers(rateLimitResult.headers);
  responseHeaders.set('Content-Type', 'application/json; charset=utf-8');
  responseHeaders.set('X-Request-Id', requestId);

  await logEntry(authResult.keyId, 200, null);

  return NextResponse.json(finalResponse, {
    status: 200,
    headers: responseHeaders,
  });
}

/**
 * Route Handler Next.js 16 App Router
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  return await handleRevenueGetRequest(request);
}
