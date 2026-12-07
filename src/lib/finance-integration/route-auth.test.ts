import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server.js';
import { handleRevenueGetRequest } from '../../app/api/integrations/finance/revenue/route.ts';
import { resetRateLimiter } from './rate-limiter.ts';
import { createApiKeySchema, rotateApiKeySchema } from '../validation/api-keys.ts';

function makeReq(
  headers: Record<string, string> = {},
  query = 'from=2026-12-01T00:00:00Z&to=2026-12-01T00:00:00Z'
) {
  return new NextRequest(`http://localhost:3000/api/integrations/finance/revenue?${query}`, {
    headers,
  });
}

describe('Finance Revenue route managed API key auth & logging', () => {
  beforeEach(() => {
    resetRateLimiter();
    process.env.FINANCE_INTEGRATION_API_KEY = 'legacy_env_secret_key';
  });

  it('returns 401 JSON with hint, docs_url, request_id, WWW-Authenticate on missing header', async () => {
    const logs: Array<Record<string, unknown>> = [];
    const res = await handleRevenueGetRequest(makeReq(), {
      authenticateManagedKey: async () => ({ ok: false, reason: 'not_found' }),
      isLegacyKeyEnabled: async () => false,
      logRequest: async (e) => {
        logs.push(e);
      },
    });
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('www-authenticate'), 'Bearer');
    assert.ok(res.headers.get('x-request-id'));
    const body = await res.json();
    assert.ok(body.error.hint.includes('Authorization: Bearer'));
    assert.ok(body.error.docs_url.endsWith('/developer/finance'));
    assert.ok(body.error.request_id);
    assert.equal(logs.length, 1);
    assert.equal(logs[0].statusCode, 401);
  });

  it('returns friendly HTML 401 (noindex) when Accept contains text/html', async () => {
    const res = await handleRevenueGetRequest(
      makeReq({ accept: 'text/html,application/xhtml+xml' }),
      {
        authenticateManagedKey: async () => ({ ok: false, reason: 'not_found' }),
        isLegacyKeyEnabled: async () => false,
        logRequest: async () => {},
      }
    );
    assert.equal(res.status, 401);
    assert.ok(res.headers.get('content-type')?.includes('text/html'));
    assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
    const html = await res.text();
    assert.ok(html.includes('Endpoint ini membutuhkan kunci API'));
    assert.ok(html.includes('/developer/finance'));
  });

  it('returns 403 for suspended, ip_not_allowed, and insufficient_scope, and 401 for revoked/expired', async () => {
    for (const [reason, expectedStatus] of [
      ['suspended', 403],
      ['ip_not_allowed', 403],
      ['insufficient_scope', 403],
      ['revoked', 401],
      ['expired', 401],
    ] as const) {
      const res = await handleRevenueGetRequest(
        makeReq({ authorization: 'Bearer pos_live_dummy' }),
        {
          authenticateManagedKey: async () => ({
            ok: false,
            key_id: 'key-1',
            reason,
            expires_at: '2026-01-01T00:00:00Z',
          }),
          isLegacyKeyEnabled: async () => true,
          logRequest: async () => {},
        }
      );
      assert.equal(res.status, expectedStatus, `Failed for reason=${reason}`);
    }
  });

  it('enforces per-key rate limit 429 and returns byte-identical payload for managed vs legacy key', async () => {
    const managedRes = await handleRevenueGetRequest(
      makeReq({ authorization: 'Bearer pos_live_valid' }),
      {
        authenticateManagedKey: async () => ({
          ok: true,
          key_id: 'key-rate-1',
          key_name: 'Finance',
          rate_limit: 1,
        }),
        isLegacyKeyEnabled: async () => true,
        logRequest: async () => {},
      }
    );
    assert.equal(managedRes.status, 200);
    const managedJson = await managedRes.json();

    // Second call with same key hits 429
    const limitedRes = await handleRevenueGetRequest(
      makeReq({ authorization: 'Bearer pos_live_valid' }),
      {
        authenticateManagedKey: async () => ({
          ok: true,
          key_id: 'key-rate-1',
          key_name: 'Finance',
          rate_limit: 1,
        }),
        isLegacyKeyEnabled: async () => true,
        logRequest: async () => {},
      }
    );
    assert.equal(limitedRes.status, 429);
    assert.equal(limitedRes.headers.get('x-ratelimit-limit'), '1');

    // Legacy key enabled -> byte-identical payload
    const legacyRes = await handleRevenueGetRequest(
      makeReq({ authorization: 'Bearer legacy_env_secret_key' }),
      {
        authenticateManagedKey: async () => ({ ok: false, reason: 'not_found' }),
        isLegacyKeyEnabled: async () => true,
        logRequest: async () => {},
      }
    );
    assert.equal(legacyRes.status, 200);
    const legacyJson = await legacyRes.json();
    assert.deepEqual(
      { ...managedJson, generated_at: 'fixed' },
      { ...legacyJson, generated_at: 'fixed' }
    );

    // Legacy key disabled -> 401
    const legacyOffRes = await handleRevenueGetRequest(
      makeReq({ authorization: 'Bearer legacy_env_secret_key' }),
      {
        authenticateManagedKey: async () => ({ ok: false, reason: 'not_found' }),
        isLegacyKeyEnabled: async () => false,
        logRequest: async () => {},
      }
    );
    assert.equal(legacyOffRes.status, 401);
  });

  it('validates createApiKeySchema and rotateApiKeySchema inputs', () => {
    assert.equal(
      createApiKeySchema.safeParse({
        name: 'Finance Prod',
        scopes: ['revenue:read'],
        expiryDays: 90,
        ipAllowlistRaw: '203.0.113.10\n198.51.100.2',
        rateLimitPerMin: 120,
      }).success,
      true
    );
    assert.equal(
      createApiKeySchema.safeParse({
        name: 'A',
        scopes: ['revenue:read'],
        expiryDays: 90,
        ipAllowlistRaw: 'not-an-ip',
        rateLimitPerMin: 5,
      }).success,
      false
    );
    assert.equal(
      rotateApiKeySchema.safeParse({
        id: '00000000-0000-4000-8000-000000000001',
        graceHours: 24,
      }).success,
      true
    );
  });
});
