import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server.js';
import { validateTestPanelInputs } from './test-panel-validation.ts';
import { handleRevenueGetRequest } from '../../app/api/integrations/finance/revenue/route.ts';

describe('IntegrationsTestPanel validation & 400 error_detail logging', () => {
  it('blocks limit outside 1..100, from > to, and range > 31 days', () => {
    assert.equal(
      validateTestPanelInputs({ from: '2026-12-01', to: '2026-12-07', limit: '50' }).valid,
      true
    );
    assert.equal(
      validateTestPanelInputs({ from: '2026-12-01', to: '2026-12-07', limit: '0' }).valid,
      false
    );
    assert.equal(
      validateTestPanelInputs({ from: '2026-12-01', to: '2026-12-07', limit: '101' }).valid,
      false
    );
    assert.equal(
      validateTestPanelInputs({ from: '2026-12-10', to: '2026-12-07', limit: '20' }).valid,
      false
    );
    assert.equal(
      validateTestPanelInputs({ from: '2020-01-01', to: '2026-12-31', limit: '20' }).valid,
      false
    );
  });

  it('logs sanitized raw query params (never cursor or key) into errorDetail on 400', async () => {
    const logged: Array<{ errorDetail?: string | null; statusCode: number }> = [];
    const req = new NextRequest(
      'http://localhost:3000/api/integrations/finance/revenue?from=07/12/2026&to=2026-12-08&limit=150&payment_method=ALL&cursor=secret_cursor_value',
      { headers: { authorization: 'Bearer pos_live_super_secret_key' } }
    );

    const res = await handleRevenueGetRequest(req, {
      authenticateManagedKey: async () => ({
        ok: true,
        key_id: 'key-400-log',
        key_name: 'Test',
        rate_limit: 60,
      }),
      isLegacyKeyEnabled: async () => false,
      logRequest: async (e) => {
        logged.push({ errorDetail: e.errorDetail, statusCode: e.statusCode });
      },
    });

    assert.equal(res.status, 400);
    assert.equal(logged.length, 1);
    assert.equal(logged[0].statusCode, 400);
    const detail = logged[0].errorDetail ?? '';
    assert.ok(detail.includes('07/12/2026'));
    assert.ok(detail.includes('150'));
    assert.ok(!detail.includes('secret_cursor_value'));
    assert.ok(!detail.includes('pos_live_super_secret_key'));
  });
});
