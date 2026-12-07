import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildApiKeyErrorHint,
  generateApiKey,
  hashApiKey,
} from './api-keys.ts';
import {
  buildFinanceOpenApiSpec,
  buildPostmanCollection,
  REVENUE_RESPONSE_TOP_LEVEL_KEYS,
} from './openapi.ts';

describe('API keys & OpenAPI/Postman integration spec', () => {
  it('generates pos_live_ keys with 12-char prefix and SHA-256 hash', () => {
    const k = generateApiKey();
    assert.ok(k.plaintext.startsWith('pos_live_'));
    assert.equal(k.prefix, k.plaintext.slice(0, 12));
    assert.equal(k.hash, hashApiKey(k.plaintext));
    assert.notEqual(k.hash, k.plaintext);
    assert.equal(k.hash.length, 64);
  });

  it('produces actionable Indonesian hints for every failure reason', () => {
    assert.equal(buildApiKeyErrorHint('missing_header').statusCode, 401);
    assert.ok(buildApiKeyErrorHint('missing_header').hint.includes('Authorization: Bearer'));
    assert.equal(buildApiKeyErrorHint('suspended').statusCode, 403);
    assert.equal(buildApiKeyErrorHint('ip_not_allowed').statusCode, 403);
    assert.equal(buildApiKeyErrorHint('insufficient_scope').statusCode, 403);
    assert.equal(buildApiKeyErrorHint('expired').statusCode, 401);
  });

  it('keeps OpenAPI 3.1 response schema in sync with FinanceRevenueResponse keys', () => {
    const spec = buildFinanceOpenApiSpec('https://pos.example.com');
    assert.equal(spec.openapi, '3.1.0');
    const props = Object.keys(spec.components.schemas.FinanceRevenueResponse.properties);
    for (const key of REVENUE_RESPONSE_TOP_LEVEL_KEYS) {
      assert.ok(props.includes(key), `Missing ${key} in OpenAPI schema`);
    }
  });

  it('builds a valid Postman v2.1 collection with base_url and api_key variables', () => {
    const col = buildPostmanCollection('https://pos.example.com');
    assert.ok(col.info.schema.includes('v2.1.0'));
    assert.ok(col.variable.some((v) => v.key === 'base_url'));
    assert.ok(col.variable.some((v) => v.key === 'api_key'));
    assert.ok(col.item.length >= 2);
  });
});
