import { NextResponse } from 'next/server';
import { buildPostmanCollection } from '@/lib/finance-integration/openapi';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(buildPostmanCollection(), {
    headers: {
      'Cache-Control': 'no-store',
      'Content-Disposition': 'attachment; filename="puri-donuts-finance-api.postman_collection.json"',
    },
  });
}
