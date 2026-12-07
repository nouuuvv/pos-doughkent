import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';

/**
 * Additive Finance integration endpoint returning VOIDed orders for reversal ingestion.
 * Uses the same Bearer API key authentication as /api/integrations/finance/revenue.
 */
export async function GET(request: NextRequest) {
  const expectedKey = process.env.FINANCE_API_KEY?.trim();
  const authHeader = request.headers.get('authorization') || '';
  const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!expectedKey || provided !== expectedKey) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const sp = request.nextUrl.searchParams;
  const from = sp.get('from') || null;
  const to = sp.get('to') || null;
  const limit = Math.min(Math.max(Number(sp.get('limit') || 50) || 50, 1), 200);
  const cursorVoidedAt = sp.get('cursor_voided_at') || null;
  const cursorId = sp.get('cursor_id') || null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminAny = getAdminClient() as any;
  const { data, error } = await adminAny.rpc('get_finance_voids_batch', {
    p_from: from,
    p_to: to,
    p_limit: limit,
    p_cursor_voided_at: cursorVoidedAt,
    p_cursor_id: cursorId,
  });

  if (error) {
    return NextResponse.json({ error: 'Failed to load voided orders' }, { status: 500 });
  }

  const items = (data ?? []) as Array<{
    id: string;
    order_number: string;
    total_amount: number;
    voided_at: string;
    void_reason: string;
  }>;
  const last = items[items.length - 1];

  return NextResponse.json({
    items,
    next_cursor: last ? { voided_at: last.voided_at, id: last.id } : null,
  });
}
