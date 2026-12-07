import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server.js';
import {
  validateFinanceApiKey,
  safeTokenCompare,
} from './auth.ts';
import {
  createSignedCursor,
  verifySignedCursor,
  type BoundCursorPayload,
} from './cursor.ts';
import {
  validateRevenueQueryParams,
  getDefaultDateRangeWib,
} from './validator.ts';
import {
  checkRateLimit,
  generateRateLimitKey,
  resetRateLimiterForTesting,
  setRateLimitConfigForTesting,
} from './rate-limiter.ts';
import { handleRevenueGetRequest } from '../../app/api/integrations/finance/revenue/route.ts';

const TEST_SECRET = 'test-finance-cursor-secret-key-super-secure-32chars!';
const ACTIVE_API_KEY = 'puri_live_finance_key_abc123456789';
const PREVIOUS_API_KEY = 'puri_prev_finance_key_xyz987654321';

describe('Phase 5C.2B Finance Revenue Integration Test Suite', () => {
  beforeEach(() => {
    process.env.FINANCE_INTEGRATION_CURSOR_SECRET = TEST_SECRET;
    process.env.FINANCE_INTEGRATION_API_KEY = ACTIVE_API_KEY;
    process.env.FINANCE_INTEGRATION_API_KEY_PREVIOUS = PREVIOUS_API_KEY;
    resetRateLimiterForTesting();
  });

  describe('1. Authentication & API Key Security', () => {
    it('1.1 safeTokenCompare aman terhadap token dengan panjang berbeda tanpa melempar RangeError', () => {
      assert.equal(safeTokenCompare('short', 'much-longer-expected-token-value'), false);
      assert.equal(safeTokenCompare('', 'expected'), false);
      assert.equal(safeTokenCompare('same-token', 'same-token'), true);
    });

    it('1.2 Menolak request tanpa header Authorization', () => {
      const result = validateFinanceApiKey(null);
      assert.equal(result.isValid, false);
      assert.equal(result.statusCode, 401);
      assert.equal(result.errorCode, 'UNAUTHORIZED');
    });

    it('1.3 Menolak request dengan format bukan Bearer', () => {
      const result = validateFinanceApiKey('Basic dXNlcjpwYXNz');
      assert.equal(result.isValid, false);
      assert.equal(result.statusCode, 401);
      assert.equal(result.errorCode, 'UNAUTHORIZED');
    });

    it('1.4 Menolak request dengan token Bearer kosong', () => {
      const result = validateFinanceApiKey('Bearer   ');
      assert.equal(result.isValid, false);
      assert.equal(result.statusCode, 401);
      assert.equal(result.errorCode, 'UNAUTHORIZED');
    });

    it('1.5 Menolak request dengan API key yang salah', () => {
      const result = validateFinanceApiKey('Bearer invalid_token_123');
      assert.equal(result.isValid, false);
      assert.equal(result.statusCode, 401);
      assert.equal(result.errorCode, 'UNAUTHORIZED');
    });

    it('1.6 Mengizinkan request dengan active API key valid', () => {
      const result = validateFinanceApiKey(`Bearer ${ACTIVE_API_KEY}`);
      assert.equal(result.isValid, true);
    });

    it('1.7 Mengizinkan request dengan previous API key valid selama masa rotasi', () => {
      const result = validateFinanceApiKey(`Bearer ${PREVIOUS_API_KEY}`);
      assert.equal(result.isValid, true);
    });

    it('1.8 Menghasilkan error konfigurasi internal jika tidak ada kunci yang diatur di environment', () => {
      delete process.env.FINANCE_INTEGRATION_API_KEY;
      delete process.env.FINANCE_INTEGRATION_API_KEY_PREVIOUS;

      const result = validateFinanceApiKey('Bearer some_token');
      assert.equal(result.isValid, false);
      assert.equal(result.statusCode, 500);
      assert.equal(result.errorCode, 'INTERNAL_SERVER_ERROR');
    });
  });

  describe('2. Signed Cursor Pagination & Query Binding (HMAC-SHA256)', () => {
    const samplePayload: BoundCursorPayload = {
      t: '2026-11-01T08:30:00.123456+07:00',
      id: 'c7a8b6e2-9b2f-410a-8d5f-9e7f8c1a2b3c',
      from: '2026-11-01T00:00:00+07:00',
      to: '2026-11-02T00:00:00+07:00',
      pm: 'ALL',
    };

    it('2.1 Menghasilkan kursor yang valid dan dapat diverifikasi kembali dengan metadata lengkap', () => {
      const signedCursor = createSignedCursor(samplePayload, TEST_SECRET);
      assert.ok(typeof signedCursor === 'string');
      assert.ok(signedCursor.includes('.'));

      const verifyResult = verifySignedCursor(signedCursor, TEST_SECRET);
      assert.equal(verifyResult.isValid, true);
      assert.deepEqual(verifyResult.payload, samplePayload);
    });

    it('2.2 Mempertahankan presisi mikrodetik penuh tanpa pemotongan milidetik', () => {
      const signedCursor = createSignedCursor(samplePayload, TEST_SECRET);
      const verifyResult = verifySignedCursor(signedCursor, TEST_SECRET);

      assert.equal(verifyResult.isValid, true);
      assert.equal(verifyResult.payload?.t, '2026-11-01T08:30:00.123456+07:00');
    });

    it('2.3 Menolak kursor dengan tanda tangan HMAC yang salah atau telah dimanipulasi', () => {
      const signedCursor = createSignedCursor(samplePayload, TEST_SECRET);
      const [payloadPart] = signedCursor.split('.');
      const tamperedCursor = `${payloadPart}.tampered_signature_xyz`;

      const verifyResult = verifySignedCursor(tamperedCursor, TEST_SECRET);
      assert.equal(verifyResult.isValid, false);
      assert.match(verifyResult.errorMessage || '', /tanda tangan HMAC kursor tidak cocok/i);
    });

    it('2.4 Menolak kursor jika payload diubah secara sepihak', () => {
      const signedCursor = createSignedCursor(samplePayload, TEST_SECRET);
      const [, signaturePart] = signedCursor.split('.');

      const fakePayload = Buffer.from(
        JSON.stringify({ ...samplePayload, t: '2026-12-01T00:00:00+07:00' }),
        'utf8'
      ).toString('base64url');

      const tamperedCursor = `${fakePayload}.${signaturePart}`;
      const verifyResult = verifySignedCursor(tamperedCursor, TEST_SECRET);
      assert.equal(verifyResult.isValid, false);
    });

    it('2.5 Menolak token kursor malformed tanpa pemisah titik', () => {
      const verifyResult = verifySignedCursor('notavalidcursorformat', TEST_SECRET);
      assert.equal(verifyResult.isValid, false);
      assert.match(verifyResult.errorMessage || '', /format token kursor tidak valid/i);
    });

    it('2.6 Menolak kursor dengan payload JSON tidak valid', () => {
      const invalidJsonPayload = Buffer.from('invalid-non-json-string', 'utf8').toString('base64url');
      const signature = createSignedCursor(samplePayload, TEST_SECRET).split('.')[1];
      const malformedCursor = `${invalidJsonPayload}.${signature}`;

      const verifyResult = verifySignedCursor(malformedCursor, TEST_SECRET);
      assert.equal(verifyResult.isValid, false);
    });

    it('2.7 Menolak kursor jika field id bukan format UUID valid', () => {
      const badIdPayload = {
        t: '2026-11-01T08:30:00.123456+07:00',
        id: 'not-a-uuid',
        from: '2026-11-01T00:00:00+07:00',
        to: '2026-11-02T00:00:00+07:00',
        pm: 'ALL',
      };
      const secret = TEST_SECRET;
      const jsonStr = JSON.stringify(badIdPayload);
      const enc = Buffer.from(jsonStr, 'utf8').toString('base64url');
      const sig = crypto.createHmac('sha256', secret).update(enc).digest('base64url');

      const verifyResult = verifySignedCursor(`${enc}.${sig}`, TEST_SECRET);
      assert.equal(verifyResult.isValid, false);
      assert.match(verifyResult.errorMessage || '', /format UUID/i);
    });

    it('2.8 Menolak kursor jika metadata query binding tidak lengkap', () => {
      const incompletePayload = {
        t: '2026-11-01T08:30:00.123456+07:00',
        id: 'c7a8b6e2-9b2f-410a-8d5f-9e7f8c1a2b3c',
        // from, to, pm tidak ada
      };
      const secret = TEST_SECRET;
      const jsonStr = JSON.stringify(incompletePayload);
      const enc = Buffer.from(jsonStr, 'utf8').toString('base64url');
      const sig = crypto.createHmac('sha256', secret).update(enc).digest('base64url');

      const verifyResult = verifySignedCursor(`${enc}.${sig}`, TEST_SECRET);
      assert.equal(verifyResult.isValid, false);
      assert.match(verifyResult.errorMessage || '', /metadata query binding/i);
    });

    it('2.9 Validasi Cursor Query Binding pada level verifySignedCursor dengan expectedContext', () => {
      const signedCursor = createSignedCursor(samplePayload, TEST_SECRET);

      // Cocok persis
      const validContext = verifySignedCursor(signedCursor, TEST_SECRET, {
        from: samplePayload.from,
        to: samplePayload.to,
        payment_method: samplePayload.pm,
      });
      assert.equal(validContext.isValid, true);

      // from berbeda
      const wrongFrom = verifySignedCursor(signedCursor, TEST_SECRET, {
        from: '2026-11-05T00:00:00+07:00',
        to: samplePayload.to,
        payment_method: samplePayload.pm,
      });
      assert.equal(wrongFrom.isValid, false);
      assert.match(wrongFrom.errorMessage || '', /parameter 'from' berbeda/i);

      // to berbeda
      const wrongTo = verifySignedCursor(signedCursor, TEST_SECRET, {
        from: samplePayload.from,
        to: '2026-11-10T00:00:00+07:00',
        payment_method: samplePayload.pm,
      });
      assert.equal(wrongTo.isValid, false);
      assert.match(wrongTo.errorMessage || '', /parameter 'to' berbeda/i);

      // payment_method berbeda
      const wrongMethod = verifySignedCursor(signedCursor, TEST_SECRET, {
        from: samplePayload.from,
        to: samplePayload.to,
        payment_method: 'QRIS',
      });
      assert.equal(wrongMethod.isValid, false);
      assert.match(wrongMethod.errorMessage || '', /parameter 'payment_method' berbeda/i);
    });
  });

  describe('3. Query Parameter Validation', () => {
    it('3.1 Menghasilkan default from dan to berbasis waktu WIB hari ini dan esok hari', () => {
      const refDate = new Date('2026-11-05T03:00:00.000Z'); // 10:00 WIB
      const defaults = getDefaultDateRangeWib(refDate);

      assert.equal(defaults.defaultFrom, '2026-11-05T00:00:00+07:00');
      assert.equal(defaults.defaultTo, '2026-11-06T00:00:00+07:00');

      const validation = validateRevenueQueryParams({}, refDate);
      assert.equal(validation.isValid, true);
      if (validation.isValid) {
        assert.equal(validation.data.from, '2026-11-05T00:00:00+07:00');
        assert.equal(validation.data.to, '2026-11-06T00:00:00+07:00');
        assert.equal(validation.data.limit, 50);
        assert.equal(validation.data.payment_method, 'ALL');
        assert.equal(validation.data.isEmptyRange, false);
      }
    });

    it('3.2 Menolak format timestamp invalid pada parameter from dan to', () => {
      const res1 = validateRevenueQueryParams({ from: 'bukan-tanggal' });
      assert.equal(res1.isValid, false);
      if (!res1.isValid) {
        assert.equal(res1.errorCode, 'INVALID_PARAMETER');
      }

      const res2 = validateRevenueQueryParams({ to: '2026-13-45T99:99:99Z' });
      assert.equal(res2.isValid, false);
      if (!res2.isValid) {
        assert.equal(res2.errorCode, 'INVALID_PARAMETER');
      }
    });

    it('3.3 Menolak kondisi from > to dengan HTTP 400 INVALID_PARAMETER', () => {
      const result = validateRevenueQueryParams({
        from: '2026-11-05T10:00:00+07:00',
        to: '2026-11-04T10:00:00+07:00',
      });
      assert.equal(result.isValid, false);
      if (!result.isValid) {
        assert.equal(result.errorCode, 'INVALID_PARAMETER');
        assert.match(result.errorMessage, /harus mendahului atau sama dengan/i);
      }
    });

    it('3.4 Menandai isEmptyRange = true jika from == to', () => {
      const result = validateRevenueQueryParams({
        from: '2026-11-05T00:00:00+07:00',
        to: '2026-11-05T00:00:00+07:00',
      });
      assert.equal(result.isValid, true);
      if (result.isValid) {
        assert.equal(result.data.isEmptyRange, true);
      }
    });

    it('3.5 Mengizinkan rentang 1 tahun tanpa kursor dan menolak rentang lebih dari 5 tahun', () => {
      const okYear = validateRevenueQueryParams({
        from: '2026-01-01',
        to: '2026-12-31',
      });
      assert.equal(okYear.isValid, true);

      const result = validateRevenueQueryParams({
        from: '2020-01-01T00:00:00+07:00',
        to: '2026-12-31T00:00:00+07:00', // > 5 tahun
      });
      assert.equal(result.isValid, false);
      if (!result.isValid) {
        assert.equal(result.errorCode, 'INVALID_PARAMETER');
        assert.match(result.errorMessage, /maksimal 5 tahun/i);
      }
    });

    it('3.6 Mengizinkan rentang waktu lebih dari 31 hari jika menyertakan kursor valid', () => {
      const validCursor = createSignedCursor(
        {
          t: '2026-10-15T08:00:00+07:00',
          id: 'c7a8b6e2-9b2f-410a-8d5f-9e7f8c1a2b3c',
          from: '2026-10-01T00:00:00+07:00',
          to: '2026-11-15T00:00:00+07:00',
          pm: 'ALL',
        },
        TEST_SECRET
      );

      const result = validateRevenueQueryParams({
        from: '2026-10-01T00:00:00+07:00',
        to: '2026-11-15T00:00:00+07:00',
        cursor: validCursor,
      });

      assert.equal(result.isValid, true);
      if (result.isValid) {
        assert.equal(result.data.cursor?.id, 'c7a8b6e2-9b2f-410a-8d5f-9e7f8c1a2b3c');
      }
    });

    it('3.7 Validasi parameter limit: menolak limit 0, 101, desimal, dan non-numerik', () => {
      const invalidLimits = ['0', '101', '50.5', '-10', 'abc', 'null'];
      for (const val of invalidLimits) {
        const res = validateRevenueQueryParams({ limit: val });
        assert.equal(res.isValid, false, `Limit ${val} seharusnya ditolak`);
        if (!res.isValid) {
          assert.equal(res.errorCode, 'INVALID_PARAMETER');
        }
      }

      // Valid limit
      const validRes = validateRevenueQueryParams({ limit: '25' });
      assert.equal(validRes.isValid, true);
      if (validRes.isValid) {
        assert.equal(validRes.data.limit, 25);
      }
    });

    it('3.8 Validasi payment_method: menerima metode resmi case-insensitive dan menolak metode tidak dikenal', () => {
      const validMethods = ['all', 'tunai', 'QRIS', 'transfer', 'Lainnya', 'SPLIT'];
      for (const m of validMethods) {
        const res = validateRevenueQueryParams({ payment_method: m });
        assert.equal(res.isValid, true, `Metode ${m} seharusnya valid`);
        if (res.isValid) {
          assert.equal(res.data.payment_method, m.toUpperCase());
        }
      }

      const invalidRes = validateRevenueQueryParams({ payment_method: 'CRYPTO' });
      assert.equal(invalidRes.isValid, false);
      if (!invalidRes.isValid) {
        assert.equal(invalidRes.errorCode, 'INVALID_PARAMETER');
        assert.match(invalidRes.errorMessage, /Nilai yang didukung/i);
      }
    });

    it('3.9 Menolak kursor palsu dengan kode INVALID_CURSOR', () => {
      const res = validateRevenueQueryParams({ cursor: 'fake.cursor' });
      assert.equal(res.isValid, false);
      if (!res.isValid) {
        assert.equal(res.errorCode, 'INVALID_CURSOR');
      }
    });
  });

  describe('4. Rate Limiting', () => {
    it('4.1 Memperbolehkan request normal dan mencatat sisa kuota', () => {
      const key = generateRateLimitKey('client-test-1');
      const res1 = checkRateLimit(key);
      assert.equal(res1.isAllowed, true);
      assert.equal(res1.limit, 60);
      assert.equal(res1.remaining, 59);

      const res2 = checkRateLimit(key);
      assert.equal(res2.isAllowed, true);
      assert.equal(res2.remaining, 58);
    });

    it('4.2 Menolak request ketika batas 60 request per menit terlampaui', () => {
      const key = generateRateLimitKey('client-test-burst');
      setRateLimitConfigForTesting(5, 60000); // Setel batas kecil 5 req untuk pengujian

      for (let i = 0; i < 5; i++) {
        const r = checkRateLimit(key);
        assert.equal(r.isAllowed, true);
      }

      // Request ke-6 harus ditolak
      const blocked = checkRateLimit(key);
      assert.equal(blocked.isAllowed, false);
      assert.equal(blocked.remaining, 0);
      assert.ok(blocked.retryAfterSeconds > 0);
      assert.ok(blocked.headers['Retry-After']);
      assert.equal(blocked.headers['X-RateLimit-Remaining'], '0');
    });
  });

  describe('5. Route Handler End-to-End Flow & Contract Verification', () => {
    type MockSupabase = NonNullable<Parameters<typeof handleRevenueGetRequest>[1]>['supabaseClient'];

    function createMockRequest(url: string, headers: Record<string, string> = {}): NextRequest {
      return new NextRequest(new URL(url, 'http://localhost:3000'), {
        method: 'GET',
        headers: new Headers(headers),
      });
    }

    it('5.1 Mengembalikan HTTP 401 UNAUTHORIZED jika header Authorization tidak ada', async () => {
      const req = createMockRequest('/api/integrations/finance/revenue');
      const res = await handleRevenueGetRequest(req);

      assert.equal(res.status, 401);
      const body = await res.json();
      assert.equal(body.error.code, 'UNAUTHORIZED');
      assert.match(body.error.message, /Authorization/i);
    });

    it('5.2 Mengembalikan HTTP 401 UNAUTHORIZED jika token salah', async () => {
      const req = createMockRequest('/api/integrations/finance/revenue', {
        Authorization: 'Bearer wrong_token',
      });
      const res = await handleRevenueGetRequest(req);

      assert.equal(res.status, 401);
      const body = await res.json();
      assert.equal(body.error.code, 'UNAUTHORIZED');
    });

    it('5.3 Mengembalikan HTTP 400 INVALID_PARAMETER jika parameter tidak valid', async () => {
      const req = createMockRequest('/api/integrations/finance/revenue?limit=999', {
        Authorization: `Bearer ${ACTIVE_API_KEY}`,
      });
      const res = await handleRevenueGetRequest(req);

      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.error.code, 'INVALID_PARAMETER');
    });

    it('5.4 Mengembalikan HTTP 200 array kosong jika from == to tanpa memanggil RPC database', async () => {
      let rpcWasCalled = false;
      const mockSupabase = {
        rpc: async () => {
          rpcWasCalled = true;
          return { data: null, error: null };
        },
      } as unknown as MockSupabase;

      const req = createMockRequest(
        '/api/integrations/finance/revenue?from=2026-11-01T00:00:00+07:00&to=2026-11-01T00:00:00+07:00',
        {
          Authorization: `Bearer ${ACTIVE_API_KEY}`,
        }
      );

      const res = await handleRevenueGetRequest(req, { supabaseClient: mockSupabase });
      assert.equal(res.status, 200);
      assert.equal(rpcWasCalled, false, 'RPC seharusnya tidak dipanggil untuk rentang kosong');

      const body = await res.json();
      assert.equal(body.source_system, 'pos-puri-donuts');
      assert.equal(body.version, '1.2');
      assert.equal(body.summary.record_count, 0);
      assert.deepEqual(body.data, []);
      assert.equal(body.pagination.has_more, false);
      assert.equal(body.pagination.next_cursor, null);
    });

    it('5.5 Memproses respons RPC yang sukses, menandatangani kursor HMAC dengan Query Binding, dan menghapus next_cursor_raw', async () => {
      const mockRpcResponse = {
        source_system: 'pos-puri-donuts',
        version: '1.2',
        generated_at: '2026-11-05T06:00:00.000000Z',
        period: {
          from: '2026-11-01T00:00:00.000000+07:00',
          to: '2026-11-02T00:00:00.000000+07:00',
          timezone: 'Asia/Jakarta',
        },
        summary: {
          record_count: 1,
          total_gross_sales: 150000.0,
          total_discount: 15000.0,
          total_net_sales: 135000.0,
          total_tax: 14850.0,
          total_paid: 149850.0,
        },
        data: [
          {
            source_order_id: 'c7a8b6e2-9b2f-410a-8d5f-9e7f8c1a2b3c',
            order_number: '#TRX-20261101-1001',
            payment_status: 'PAID',
            created_at: '2026-11-01T08:30:00.123456+07:00',
            paid_at: '2026-11-01T08:30:00.123456+07:00',
            customer_id: 'a1b2c3d4-5e6f-7a8b-9c0d-1e2f3a4b5c6d',
            cashier: {
              id: 'e4f5a6b7-1c2d-4e5f-9a0b-1c2d3e4f5a6b',
              name: 'Siti Rahma',
            },
            financials: {
              currency: 'IDR',
              gross_sales: 150000.0,
              discount_type: 'PERCENT',
              discount_value: 10.0,
              discount: 15000.0,
              net_sales: 135000.0,
              tax_rate: 11.0,
              tax: 14850.0,
              total_paid: 149850.0,
            },
            payment: {
              payment_id: 'p8c9d0e1-2f3a-4b5c-6d7e-8f9a0b1c2d3e',
              method: 'QRIS',
              label: 'QRIS BCA',
              amount: 149850.0,
              cash_received: null,
              change_amount: null,
            },
            items: [
              {
                item_id: 'd1e2f3a4-b5c6-7d8e-9f0a-1b2c3d4e5f6a',
                product_id: 'f3a4b5c6-d7e8-9f0a-1b2c-3d4e5f6a7b8c',
                product_name: 'Donat Keju Spesial',
                unit_price: 12500.0,
                quantity: 12,
                subtotal: 150000.0,
              },
            ],
          },
        ],
        pagination: {
          limit: 1,
          has_more: true,
          next_cursor: null,
          next_cursor_raw: {
            t: '2026-11-01T08:30:00.123456+07:00',
            id: 'c7a8b6e2-9b2f-410a-8d5f-9e7f8c1a2b3c',
          },
        },
      };

      const mockSupabase = {
        rpc: async () => {
          return { data: mockRpcResponse, error: null };
        },
      } as unknown as MockSupabase;

      const req = createMockRequest(
        '/api/integrations/finance/revenue?from=2026-11-01T00:00:00+07:00&to=2026-11-02T00:00:00+07:00&limit=1&payment_method=ALL',
        {
          Authorization: `Bearer ${ACTIVE_API_KEY}`,
        }
      );

      const res = await handleRevenueGetRequest(req, { supabaseClient: mockSupabase });
      assert.equal(res.status, 200);

      const body = await res.json();
      assert.equal(body.source_system, 'pos-puri-donuts');
      assert.equal(body.version, '1.2');
      assert.equal(body.summary.record_count, 1);
      assert.equal(body.summary.total_net_sales, 135000.0);

      // Verifikasi kursor ditandatangani HMAC
      assert.equal(body.pagination.has_more, true);
      assert.ok(typeof body.pagination.next_cursor === 'string');

      const verified = verifySignedCursor(body.pagination.next_cursor, TEST_SECRET);
      assert.equal(verified.isValid, true);
      assert.equal(verified.payload?.id, 'c7a8b6e2-9b2f-410a-8d5f-9e7f8c1a2b3c');
      // Verifikasi query binding tersimpan dalam kursor
      assert.equal(verified.payload?.from, '2026-11-01T00:00:00+07:00');
      assert.equal(verified.payload?.to, '2026-11-02T00:00:00+07:00');
      assert.equal(verified.payload?.pm, 'ALL');

      // VERIFIKASI KRITIS: next_cursor_raw TIDAK PERNAH BOCOR
      assert.equal(body.pagination.next_cursor_raw, undefined);
      assert.equal(body._raw_created_at, undefined);
      assert.equal(body._raw_id, undefined);
    });

    it('5.6 Mengembalikan HTTP 500 INTERNAL_SERVER_ERROR jika database RPC mengalami error', async () => {
      const mockSupabase = {
        rpc: async () => {
          return {
            data: null,
            error: {
              code: 'P0001',
              message: 'Integritas pembayaran gagal: Order PAID tanpa pembayaran ditemukan',
            },
          };
        },
      } as unknown as MockSupabase;

      const req = createMockRequest('/api/integrations/finance/revenue', {
        Authorization: `Bearer ${ACTIVE_API_KEY}`,
      });

      const res = await handleRevenueGetRequest(req, { supabaseClient: mockSupabase });
      assert.equal(res.status, 500);

      const body = await res.json();
      assert.equal(body.error.code, 'INTERNAL_SERVER_ERROR');
      // Pesan error internal tidak membocorkan detail raw Postgres ke publik
      assert.equal(body.error.message, 'Gagal memproses penarikan data pendapatan dari basis data.');
    });

    it('5.7 Menolak request dengan HTTP 429 RATE_LIMIT_EXCEEDED saat kuota habis', async () => {
      setRateLimitConfigForTesting(2, 60000); // 2 requests max

      const mockSupabase = {
        rpc: async () => ({
          data: {
            source_system: 'pos-puri-donuts',
            version: '1.2',
            generated_at: new Date().toISOString(),
            period: { from: 'a', to: 'b', timezone: 'Asia/Jakarta' },
            summary: { record_count: 0 },
            data: [],
            pagination: { limit: 50, has_more: false, next_cursor: null },
          },
          error: null,
        }),
      } as unknown as MockSupabase;

      const req1 = createMockRequest('/api/integrations/finance/revenue', {
        Authorization: `Bearer ${ACTIVE_API_KEY}`,
      });
      const res1 = await handleRevenueGetRequest(req1, { supabaseClient: mockSupabase });
      assert.equal(res1.status, 200);

      const req2 = createMockRequest('/api/integrations/finance/revenue', {
        Authorization: `Bearer ${ACTIVE_API_KEY}`,
      });
      const res2 = await handleRevenueGetRequest(req2, { supabaseClient: mockSupabase });
      assert.equal(res2.status, 200);

      // Request ke-3 harus 429
      const req3 = createMockRequest('/api/integrations/finance/revenue', {
        Authorization: `Bearer ${ACTIVE_API_KEY}`,
      });
      const res3 = await handleRevenueGetRequest(req3, { supabaseClient: mockSupabase });
      assert.equal(res3.status, 429);

      const body = await res3.json();
      assert.equal(body.error.code, 'RATE_LIMIT_EXCEEDED');
      assert.ok(res3.headers.get('Retry-After'));
    });

    it('5.8 Menolak kursor jika parameter from diubah di tengah pagination (HTTP 400 INVALID_CURSOR)', async () => {
      const boundCursor = createSignedCursor({
        t: '2026-11-01T08:30:00.123456+07:00',
        id: 'c7a8b6e2-9b2f-410a-8d5f-9e7f8c1a2b3c',
        from: '2026-11-01T00:00:00+07:00',
        to: '2026-11-02T00:00:00+07:00',
        pm: 'ALL',
      });

      // Request berikutnya mengubah parameter from
      const req = createMockRequest(
        `/api/integrations/finance/revenue?from=2026-11-01T12:00:00+07:00&to=2026-11-02T00:00:00+07:00&cursor=${boundCursor}`,
        {
          Authorization: `Bearer ${ACTIVE_API_KEY}`,
        }
      );

      const res = await handleRevenueGetRequest(req);
      assert.equal(res.status, 400);

      const body = await res.json();
      assert.equal(body.error.code, 'INVALID_CURSOR');
      assert.match(body.error.message, /parameter 'from'/i);
    });

    it('5.9 Menolak kursor jika parameter to diubah di tengah pagination (HTTP 400 INVALID_CURSOR)', async () => {
      const boundCursor = createSignedCursor({
        t: '2026-11-01T08:30:00.123456+07:00',
        id: 'c7a8b6e2-9b2f-410a-8d5f-9e7f8c1a2b3c',
        from: '2026-11-01T00:00:00+07:00',
        to: '2026-11-02T00:00:00+07:00',
        pm: 'ALL',
      });

      // Request berikutnya mengubah parameter to
      const req = createMockRequest(
        `/api/integrations/finance/revenue?from=2026-11-01T00:00:00+07:00&to=2026-11-03T00:00:00+07:00&cursor=${boundCursor}`,
        {
          Authorization: `Bearer ${ACTIVE_API_KEY}`,
        }
      );

      const res = await handleRevenueGetRequest(req);
      assert.equal(res.status, 400);

      const body = await res.json();
      assert.equal(body.error.code, 'INVALID_CURSOR');
      assert.match(body.error.message, /parameter 'to'/i);
    });

    it('5.10 Menolak kursor jika parameter payment_method diubah di tengah pagination (HTTP 400 INVALID_CURSOR)', async () => {
      const boundCursor = createSignedCursor({
        t: '2026-11-01T08:30:00.123456+07:00',
        id: 'c7a8b6e2-9b2f-410a-8d5f-9e7f8c1a2b3c',
        from: '2026-11-01T00:00:00+07:00',
        to: '2026-11-02T00:00:00+07:00',
        pm: 'TUNAI',
      });

      // Request berikutnya mengubah payment_method dari TUNAI ke QRIS
      const req = createMockRequest(
        `/api/integrations/finance/revenue?from=2026-11-01T00:00:00+07:00&to=2026-11-02T00:00:00+07:00&payment_method=QRIS&cursor=${boundCursor}`,
        {
          Authorization: `Bearer ${ACTIVE_API_KEY}`,
        }
      );

      const res = await handleRevenueGetRequest(req);
      assert.equal(res.status, 400);

      const body = await res.json();
      assert.equal(body.error.code, 'INVALID_CURSOR');
      assert.match(body.error.message, /parameter 'payment_method'/i);
    });

    it('5.11 Mengizinkan kursor dengan query parameter identik dan meneruskan tuple ke database RPC', async () => {
      let passedArgs: Record<string, unknown> | null = null;
      const mockSupabase = {
        rpc: async (_fn: string, args: Record<string, unknown>) => {
          passedArgs = args;
          return {
            data: {
              source_system: 'pos-puri-donuts',
              version: '1.2',
              generated_at: new Date().toISOString(),
              period: { from: '2026-11-01T00:00:00+07:00', to: '2026-11-02T00:00:00+07:00', timezone: 'Asia/Jakarta' },
              summary: { record_count: 0 },
              data: [],
              pagination: { limit: 50, has_more: false, next_cursor: null },
            },
            error: null,
          };
        },
      } as unknown as MockSupabase;

      const boundCursor = createSignedCursor({
        t: '2026-11-01T08:30:00.123456+07:00',
        id: 'c7a8b6e2-9b2f-410a-8d5f-9e7f8c1a2b3c',
        from: '2026-11-01T00:00:00+07:00',
        to: '2026-11-02T00:00:00+07:00',
        pm: 'TUNAI',
      });

      const req = createMockRequest(
        `/api/integrations/finance/revenue?from=2026-11-01T00:00:00+07:00&to=2026-11-02T00:00:00+07:00&payment_method=TUNAI&cursor=${boundCursor}`,
        {
          Authorization: `Bearer ${ACTIVE_API_KEY}`,
        }
      );

      const res = await handleRevenueGetRequest(req, { supabaseClient: mockSupabase });
      assert.equal(res.status, 200);

      // Verifikasi argumen yang diteruskan ke RPC
      assert.equal(passedArgs!['p_cursor_created_at'], '2026-11-01T08:30:00.123456+07:00');
      assert.equal(passedArgs!['p_cursor_id'], 'c7a8b6e2-9b2f-410a-8d5f-9e7f8c1a2b3c');
      assert.equal(passedArgs!['p_payment_method'], 'TUNAI');
    });
  });
});
