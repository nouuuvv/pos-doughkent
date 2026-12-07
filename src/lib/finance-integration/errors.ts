import { NextResponse } from 'next/server.js';
import type { FinanceApiErrorCode, FinanceErrorResponse } from './types.ts';
import type { FinanceErrorDetail } from './validator.ts';
import { getIntegrationBaseUrl } from './openapi.ts';
import { renderFriendlyHtmlAuthError } from './api-keys.ts';

export interface FinanceErrorOptions {
  hint?: string;
  details?: FinanceErrorDetail[];
  requestId?: string;
  acceptHeader?: string | null;
}

/**
 * Membuat response error terstandarisasi (Kontrak API v1.3.0):
 * - JSON default dengan field tambahan: hint, docs_url, request_id
 * - WWW-Authenticate: Bearer pada 401
 * - Halaman HTML ramah (noindex) saat Accept mengandung text/html pada error auth (401/403)
 */
export function createFinanceErrorResponse(
  code: FinanceApiErrorCode | 'FORBIDDEN',
  message: string,
  statusCode: number,
  additionalHeaders?: Record<string, string>,
  options?: FinanceErrorOptions
): NextResponse<FinanceErrorResponse> | NextResponse {
  const headers = new Headers(additionalHeaders);
  const docsUrl = `${getIntegrationBaseUrl()}/developer/finance`;
  const requestId = options?.requestId || '';

  if (requestId) {
    headers.set('X-Request-Id', requestId);
  }
  if (statusCode === 401) {
    headers.set('WWW-Authenticate', 'Bearer');
  }

  const wantsHtml =
    (statusCode === 401 || statusCode === 403) &&
    Boolean(options?.acceptHeader?.includes('text/html'));

  if (wantsHtml) {
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    const html = renderFriendlyHtmlAuthError(
      docsUrl,
      options?.hint || message,
      requestId || '-'
    );
    return new NextResponse(html, { status: statusCode, headers });
  }

  headers.set('Content-Type', 'application/json; charset=utf-8');

  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(options?.hint ? { hint: options.hint } : {}),
        ...(options?.details?.length ? { details: options.details } : {}),
        docs_url: docsUrl,
        ...(requestId ? { request_id: requestId } : {}),
        timestamp: new Date().toISOString(),
      },
    },
    {
      status: statusCode,
      headers,
    }
  );
}
