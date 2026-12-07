import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server.js';
import { resolveIsoDateParam, validateRevenueQueryParams } from './validator.ts';
import { handleRevenueGetRequest } from '../../app/api/integrations/finance/revenue/route.ts';

describe('Finance Revenue API date formats & self-explaining 400 errors', () => {
  it('resolves date-only and offset-less datetimes deterministically as WIB (+07:00)', () => {
    assert.equal(resolveIsoDateParam('2026-12-07'), '2026-12-07T00:00:00+07:00');
    assert.equal(resolveIsoDateParam('2026-12-07T08:30:00'), '2026-12-07T08:30:00+07:00');
    assert.equal(resolveIsoDateParam('2026-12-07T08:30'), '2026-12-07T08:30:00+07:00');
  });

  it('preserves explicit offsets (Z, +07:00, +0700) and unencoded + space', () => {
    assert.equal(resolveIsoDateParam('2026-12-07T00:00:00Z'), '2026-12-07T00:00:00Z');
    assert.equal(resolveIsoDateParam('2026-12-07T00:00:00+07:00'), '2026-12-07T00:00:00+07:00');
    assert.equal(resolveIsoDateParam('2026-12-07T00:00:00+0700'), '2026-12-07T00:00:00+0700');
    assert.equal(resolveIsoDateParam('2026-12-07T00:00:00 07:00'), '2026-12-07T00:00:00+07:00');
  });

  it('rejects impossible calendar dates and invalid formats with hint & details', () => {
    assert.equal(resolveIsoDateParam('2026-02-30'), null);

    const bad = validateRevenueQueryParams({ from: '07/12/2026', to: '2026-12-08' });
    assert.equal(bad.isValid, false);
    if (!bad.isValid) {
      assert.equal(bad.errorCode, 'INVALID_PARAMETER');
      assert.equal(bad.errorMessage, "Parameter 'from' tidak dikenali: '07/12/2026'.");
      assert.ok(bad.errorHint.includes('2026-12-07'));
      assert.equal(bad.errorDetails[0].field, 'from');
      assert.equal(bad.errorDetails[0].received, '07/12/2026');
    }
  });

  it('handles empty strings, inclusive date-only to, explicit datetime from===to, from>to, and >31 days', () => {
    const empty = validateRevenueQueryParams({ from: '', to: '' });
    assert.equal(empty.isValid, true);

    // Date-only to=2026-12-07 is inclusive -> resolves to 2026-12-08T00:00:00+07:00
    const singleDay = validateRevenueQueryParams({ from: '2026-12-07', to: '2026-12-07' });
    assert.equal(singleDay.isValid, true);
    if (singleDay.isValid) {
      assert.equal(singleDay.data.from, '2026-12-07T00:00:00+07:00');
      assert.equal(singleDay.data.to, '2026-12-08T00:00:00+07:00');
      assert.equal(singleDay.data.isEmptyRange, false);
    }

    // Year/month rollover on inclusive date-only to
    assert.equal(
      resolveIsoDateParam('2026-12-31', { inclusiveDateOnly: true }),
      '2027-01-01T00:00:00+07:00'
    );

    // Explicit datetime from===to stays unchanged (empty range)
    const eqExplicit = validateRevenueQueryParams({
      from: '2026-12-07T00:00:00+07:00',
      to: '2026-12-07T00:00:00+07:00',
    });
    assert.equal(eqExplicit.isValid, true);
    if (eqExplicit.isValid) {
      assert.equal(eqExplicit.data.to, '2026-12-07T00:00:00+07:00');
      assert.equal(eqExplicit.data.isEmptyRange, true);
    }

    const gt = validateRevenueQueryParams({ from: '2026-12-10', to: '2026-12-07' });
    assert.equal(gt.isValid, false);

    // Full year (365 days) is valid without a cursor
    const fullYear = validateRevenueQueryParams({ from: '2026-01-01', to: '2026-12-31' });
    assert.equal(fullYear.isValid, true);

    // Sanity cap: > 5 years is rejected
    const tooLong = validateRevenueQueryParams({ from: '2020-01-01', to: '2026-12-31' });
    assert.equal(tooLong.isValid, false);
    if (!tooLong.isValid) {
      assert.equal(tooLong.errorCode, 'INVALID_PARAMETER');
      assert.ok(tooLong.errorHint.includes('5 tahun'));
    }
  });

  it('paginates through a full year range via next_cursor with no duplicates or gaps and per-page summary', async () => {
    process.env.FINANCE_INTEGRATION_CURSOR_SECRET = 'test_cursor_secret_32_chars_min_1234';
    const allOrders = [
      { id: '00000000-0000-4000-8000-000000000001', t: '2026-01-15T10:00:00.000000+07:00', amt: 10000 },
      { id: '00000000-0000-4000-8000-000000000002', t: '2026-04-10T11:00:00.000000+07:00', amt: 20000 },
      { id: '00000000-0000-4000-8000-000000000003', t: '2026-07-20T12:00:00.000000+07:00', amt: 30000 },
      { id: '00000000-0000-4000-8000-000000000004', t: '2026-10-05T13:00:00.000000+07:00', amt: 40000 },
      { id: '00000000-0000-4000-8000-000000000005', t: '2026-12-28T14:00:00.000000+07:00', amt: 50000 },
    ];

    const fakeSupabase = {
      rpc: async (_fn: string, params: Record<string, unknown>) => {
        const limit = Number(params.p_limit);
        const cTime = params.p_cursor_created_at as string | null;
        const cId = params.p_cursor_id as string | null;
        const remaining = allOrders.filter((o) => {
          if (!cTime || !cId) return true;
          return o.t > cTime || (o.t === cTime && o.id > cId);
        });
        const slice = remaining.slice(0, limit);
        const hasMore = remaining.length > limit;
        const last = slice[slice.length - 1];
        const pageTotal = slice.reduce((s, o) => s + o.amt, 0);
        return {
          data: {
            source_system: 'pos-puri-donuts',
            version: '1.2',
            generated_at: new Date().toISOString(),
            period: { from: params.p_from, to: params.p_to, timezone: 'Asia/Jakarta' },
            summary: {
              record_count: slice.length,
              total_gross_sales: pageTotal,
              total_discount: 0,
              total_net_sales: pageTotal,
              total_tax: 0,
              total_paid: pageTotal,
            },
            data: slice.map((o) => ({ source_order_id: o.id, created_at: o.t })),
            pagination: {
              limit,
              has_more: hasMore,
              next_cursor: null,
              next_cursor_raw: hasMore && last ? { t: last.t, id: last.id } : null,
            },
          },
          error: null,
        };
      },
    };

    const collected: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    let sumOfPageSummaries = 0;

    while (true) {
      const url = new URL('http://localhost:3000/api/integrations/finance/revenue');
      url.searchParams.set('from', '2026-01-01');
      url.searchParams.set('to', '2026-12-31');
      url.searchParams.set('limit', '2');
      if (cursor) url.searchParams.set('cursor', cursor);

      const res = await handleRevenueGetRequest(
        new NextRequest(url, { headers: { authorization: 'Bearer pos_live_ok' } }),
        {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          supabaseClient: fakeSupabase as any,
          authenticateManagedKey: async () => ({
            ok: true,
            key_id: 'key-page-test',
            key_name: 'Test',
            rate_limit: 60,
          }),
          isLegacyKeyEnabled: async () => false,
          logRequest: async () => {},
        }
      );
      assert.equal(res.status, 200);
      const body = await res.json();
      pages += 1;
      sumOfPageSummaries += body.summary.total_paid;
      assert.equal(body.summary.record_count, body.data.length);
      for (const row of body.data) collected.push(row.source_order_id);
      if (!body.pagination.has_more) break;
      cursor = body.pagination.next_cursor;
      assert.ok(cursor, 'Expected non-null next_cursor when has_more=true');
    }

    assert.equal(pages, 3);
    assert.deepEqual(
      collected,
      allOrders.map((o) => o.id)
    );
    assert.equal(sumOfPageSummaries, 150000);
  });

  it('returns full 400 body with hint, details, docs_url, and request_id from route', async () => {
    const req = new NextRequest(
      'http://localhost:3000/api/integrations/finance/revenue?from=07/12/2026',
      { headers: { authorization: 'Bearer pos_live_ok' } }
    );
    const res = await handleRevenueGetRequest(req, {
      authenticateManagedKey: async () => ({
        ok: true,
        key_id: 'key-date-test',
        key_name: 'Test',
        rate_limit: 60,
      }),
      isLegacyKeyEnabled: async () => false,
      logRequest: async () => {},
    });
    assert.equal(res.status, 400);
    assert.ok(res.headers.get('x-request-id'));
    const body = await res.json();
    assert.equal(body.error.code, 'INVALID_PARAMETER');
    assert.equal(body.error.message, "Parameter 'from' tidak dikenali: '07/12/2026'.");
    assert.ok(body.error.hint);
    assert.equal(body.error.details[0].field, 'from');
    assert.ok(body.error.docs_url.endsWith('/developer/finance'));
    assert.ok(body.error.request_id);
  });
});
