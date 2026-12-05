import { type NextRequest, NextResponse } from 'next/server.js';
import { getAdminClient } from '../../../../../lib/supabase/admin.ts';
import { validateFinanceApiKey } from '../../../../../lib/finance-integration/auth.ts';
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

interface RouteHandlerDependencies {
  // Opsi dependency injection khusus untuk pengujian terisolasi
  supabaseClient?: ReturnType<typeof getAdminClient>;
}

/**
 * Core business handler untuk GET /api/integrations/finance/revenue
 */
export async function handleRevenueGetRequest(
  request: NextRequest,
  dependencies: RouteHandlerDependencies = {}
): Promise<NextResponse> {
  const authHeader = request.headers.get('authorization');

  // 1. Autentikasi Bearer API Key (Active & Previous Key Support)
  const authResult = validateFinanceApiKey(authHeader);
  if (!authResult.isValid) {
    return createFinanceErrorResponse(
      authResult.errorCode || 'UNAUTHORIZED',
      authResult.errorMessage || 'Autentikasi gagal.',
      authResult.statusCode || 401
    );
  }

  // 2. Rate Limiting (60 requests per menit)
  const rateLimitIdentifier =
    authHeader || request.headers.get('x-forwarded-for') || 'default-client';
  const rateLimitKey = generateRateLimitKey(rateLimitIdentifier);
  const rateLimitResult = checkRateLimit(rateLimitKey);

  if (!rateLimitResult.isAllowed) {
    return createFinanceErrorResponse(
      'RATE_LIMIT_EXCEEDED',
      'Jumlah request melebihi batas 60 request per menit. Silakan coba kembali sesaat lagi.',
      429,
      rateLimitResult.headers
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
    return createFinanceErrorResponse(
      validationResult.errorCode,
      validationResult.errorMessage,
      400,
      rateLimitResult.headers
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
        '[Finance Revenue API] Database RPC error:',
        error.code,
        error.message
      );
      return createFinanceErrorResponse(
        'INTERNAL_SERVER_ERROR',
        'Gagal memproses penarikan data pendapatan dari basis data.',
        500,
        rateLimitResult.headers
      );
    }

    rpcData = data;
  } catch (err: unknown) {
    console.error(
      '[Finance Revenue API] Eksekusi RPC gagal:',
      err instanceof Error ? err.message : String(err)
    );
    return createFinanceErrorResponse(
      'INTERNAL_SERVER_ERROR',
      'Terjadi kegagalan komunikasi dengan basis data.',
      500,
      rateLimitResult.headers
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
