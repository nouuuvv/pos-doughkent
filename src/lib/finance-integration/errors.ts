import { NextResponse } from 'next/server.js';
import type { FinanceApiErrorCode, FinanceErrorResponse } from './types.ts';

/**
 * Membuat response JSON error terstandarisasi sesuai Kontrak API v1.2.0.
 */
export function createFinanceErrorResponse(
  code: FinanceApiErrorCode,
  message: string,
  statusCode: number,
  additionalHeaders?: Record<string, string>
): NextResponse<FinanceErrorResponse> {
  const headers = new Headers(additionalHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');

  return NextResponse.json(
    {
      error: {
        code,
        message,
        timestamp: new Date().toISOString(),
      },
    },
    {
      status: statusCode,
      headers,
    }
  );
}
