import { NextResponse } from 'next/server';
import { buildFinanceOpenApiSpec } from '@/lib/finance-integration/openapi';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(buildFinanceOpenApiSpec(), {
    headers: { 'Cache-Control': 'no-store' },
  });
}
