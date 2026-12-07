import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server.js';
import { handleRevenueSampleRequest } from '../../app/api/integrations/finance/revenue-sample/route.ts';
import { handleRevenueGetRequest } from '../../app/api/integrations/finance/revenue/route.ts';

describe('Finance Revenue sample endpoint & 500 error shape', () => {
  it('returns public sample data with sample=true, X-Sample-Data header, and honors from/to/limit', async () => {
    const req = new NextRequest(
      'http://localhost:3000/api/integrations/finance/revenue-sample?from=2026-12-01&to=2026-12-08&limit=2'
    );
    const res = await handleRevenueSampleRequest(req);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-sample-data'), 'true');
    assert.ok(res.headers.get('x-request-id'));

    const body = await res.json();
    assert.equal(body.sample, true);
    assert.equal(body.source_system, 'pos-puri-donuts');
    assert.equal(body.data.length, 2);
    assert.equal(body.summary.record_count, 2);
    assert.equal(body.pagination.has_more, false);
  });

  it('returns 500 with request_id and hint without leaking raw SQL text on RPC failure', async () => {
    const fakeSupabase = {
      rpc: async () => ({
        data: null,
        error: { code: 'P0001', message: 'SELECT * FROM public.orders failed secret SQL' },
      }),
    };
    const req = new NextRequest(
      'http://localhost:3000/api/integrations/finance/revenue?from=2026-12-01&to=2026-12-08',
      { headers: { authorization: 'Bearer pos_live_ok' } }
    );
    const res = await handleRevenueGetRequest(req, {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      supabaseClient: fakeSupabase as any,
      authenticateManagedKey: async () => ({
        ok: true,
        key_id: 'key-500-test',
        key_name: 'Test',
        rate_limit: 60,
      }),
      isLegacyKeyEnabled: async () => false,
      logRequest: async () => {},
    });
    assert.equal(res.status, 500);
    assert.ok(res.headers.get('x-request-id'));
    const body = await res.json();
    assert.equal(body.error.code, 'INTERNAL_SERVER_ERROR');
    assert.ok(body.error.request_id);
    assert.ok(body.error.hint.includes('request_id'));
    assert.ok(!JSON.stringify(body).includes('SELECT * FROM'));
  });
});
