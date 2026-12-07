#!/usr/bin/env node
/**
 * End-to-end verification script for GET /api/integrations/finance/revenue
 *
 * Usage:
 *   BASE_URL="https://pos.example.com" API_KEY="pos_live_..." [EXPIRED_API_KEY="pos_live_..."] node scripts/verify-finance-api.mjs
 */

const baseUrl = (process.env.BASE_URL || '').replace(/\/+$/, '');
const apiKey = process.env.API_KEY || '';
const expiredApiKey = process.env.EXPIRED_API_KEY || '';
const from = process.env.FROM || '2026-12-01';
const to = process.env.TO || '2026-12-07';

if (!baseUrl || !apiKey) {
  console.error('Usage: BASE_URL="https://..." API_KEY="pos_live_..." node scripts/verify-finance-api.mjs');
  process.exit(1);
}

function assert(cond, msg) {
  if (!cond) {
    console.error(`FAIL: ${msg}`);
    process.exit(1);
  }
}

async function run() {
  const endpoint = `${baseUrl}/api/integrations/finance/revenue`;

  // 1. Success (200)
  {
    const res = await fetch(`${endpoint}?from=${from}&to=${to}&limit=50`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
    });
    const body = await res.json();
    assert(res.status === 200, `Expected 200, got ${res.status}: ${JSON.stringify(body)}`);
    assert(body.source_system === 'pos-puri-donuts', 'Missing source_system');
    assert(Array.isArray(body.data), 'Missing data array');
    assert(typeof body.summary?.record_count === 'number', 'Missing summary.record_count');
    assert(Boolean(res.headers.get('x-request-id')), 'Missing X-Request-Id header');
    console.log(`PASS [1/5] Success 200 (records=${body.summary.record_count}, total_paid=${body.summary.total_paid})`);
  }

  // 2. Missing key (401)
  {
    const res = await fetch(`${endpoint}?from=${from}&to=${to}`, {
      headers: { Accept: 'application/json' },
    });
    const body = await res.json();
    assert(res.status === 401, `Expected 401 on missing key, got ${res.status}`);
    assert(res.headers.get('www-authenticate') === 'Bearer', 'Missing WWW-Authenticate: Bearer');
    assert(Boolean(body.error?.hint), 'Missing error.hint');
    console.log('PASS [2/5] Missing key -> 401 with WWW-Authenticate & hint');
  }

  // 3. Bad date (400)
  {
    const res = await fetch(`${endpoint}?from=07/12/2026&to=${to}`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
    });
    const body = await res.json();
    assert(res.status === 400, `Expected 400 on bad date, got ${res.status}`);
    assert(body.error?.code === 'INVALID_PARAMETER', `Expected INVALID_PARAMETER, got ${body.error?.code}`);
    assert(Array.isArray(body.error?.details) && body.error.details[0]?.field === 'from', 'Missing error.details');
    console.log('PASS [3/5] Bad date -> 400 INVALID_PARAMETER with details');
  }

  // 4. Expired key (401) — optional if EXPIRED_API_KEY env is provided
  if (expiredApiKey) {
    const res = await fetch(`${endpoint}?from=${from}&to=${to}`, {
      headers: { Authorization: `Bearer ${expiredApiKey}`, Accept: 'application/json' },
    });
    const body = await res.json();
    assert(res.status === 401, `Expected 401 on expired key, got ${res.status}`);
    assert(Boolean(body.error?.hint), 'Missing expired hint');
    console.log('PASS [4/5] Expired key -> 401 with hint');
  } else {
    console.log('SKIP [4/5] Expired key (set EXPIRED_API_KEY to test)');
  }

  // 5. Pagination (limit=1 + next_cursor loop, max 5 pages)
  {
    let cursor = null;
    let pages = 0;
    const seenIds = new Set();
    while (pages < 5) {
      const url = new URL(endpoint);
      url.searchParams.set('from', from);
      url.searchParams.set('to', to);
      url.searchParams.set('limit', '1');
      if (cursor) url.searchParams.set('cursor', cursor);

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      });
      const body = await res.json();
      assert(res.status === 200, `Pagination page ${pages + 1} failed: ${res.status}`);
      for (const row of body.data) {
        assert(!seenIds.has(row.source_order_id), `Duplicate order in pagination: ${row.source_order_id}`);
        seenIds.add(row.source_order_id);
      }
      pages += 1;
      if (!body.pagination?.has_more) break;
      cursor = body.pagination.next_cursor;
      assert(Boolean(cursor), 'has_more=true but next_cursor is null');
    }
    console.log(`PASS [5/5] Pagination OK (pages=${pages}, unique_records=${seenIds.size})`);
  }

  console.log('ALL FINANCE API CHECKS PASSED.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
