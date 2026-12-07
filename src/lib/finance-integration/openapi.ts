export function getIntegrationBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

export const REVENUE_RESPONSE_TOP_LEVEL_KEYS = [
  'source_system',
  'version',
  'generated_at',
  'period',
  'summary',
  'data',
  'pagination',
] as const;

export function buildFinanceOpenApiSpec(baseUrl = getIntegrationBaseUrl()) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Puri Donuts POS — Finance Revenue Integration API',
      version: '1.3.0',
      description:
        'Read-only API untuk sinkronisasi transaksi lunas (PAID) ke sistem Finance. Hanya boleh dipanggil dari backend server dengan Bearer API Key.',
    },
    servers: [{ url: baseUrl }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Gunakan kunci API format pos_live_... dari Pengaturan > Integrasi.',
        },
      },
      schemas: {
        FinanceRevenueResponse: {
          type: 'object',
          required: [...REVENUE_RESPONSE_TOP_LEVEL_KEYS],
          properties: {
            source_system: { type: 'string', example: 'pos-puri-donuts' },
            version: { type: 'string', example: '1.2' },
            generated_at: { type: 'string', format: 'date-time' },
            period: {
              type: 'object',
              properties: {
                from: { type: 'string', example: '2026-12-07T00:00:00+07:00' },
                to: { type: 'string', example: '2026-12-08T00:00:00+07:00' },
                timezone: { type: 'string', example: 'Asia/Jakarta' },
              },
            },
            summary: {
              type: 'object',
              description:
                'Ringkasan angka per-halaman (per batch yang dikembalikan pada respons ini, bukan total seluruh rentang tanggal).',
              properties: {
                record_count: { type: 'integer' },
                total_gross_sales: { type: 'number' },
                total_discount: { type: 'number' },
                total_net_sales: { type: 'number' },
                total_tax: { type: 'number', description: 'Liabilitas pajak, bukan revenue' },
                total_paid: { type: 'number' },
              },
            },
            data: { type: 'array', items: { type: 'object' } },
            pagination: {
              type: 'object',
              properties: {
                limit: { type: 'integer' },
                has_more: { type: 'boolean' },
                next_cursor: { type: ['string', 'null'] },
              },
            },
          },
        },
        FinanceErrorResponse: {
          type: 'object',
          properties: {
            error: {
              type: 'object',
              properties: {
                code: { type: 'string' },
                message: { type: 'string' },
                hint: { type: 'string' },
                details: { type: 'array', items: { type: 'object' } },
                docs_url: { type: 'string' },
                request_id: { type: 'string' },
                timestamp: { type: 'string', format: 'date-time' },
              },
            },
          },
        },
      },
    },
    paths: {
      '/api/integrations/finance/revenue': {
        get: {
          summary: 'Ambil daftar transaksi lunas (PAID)',
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              name: 'from',
              in: 'query',
              description: 'Batas awal inklusif. Format YYYY-MM-DD (00:00:00+07:00 WIB) atau timestamp ISO 8601.',
              schema: { type: 'string' },
              example: '2026-12-01',
            },
            {
              name: 'to',
              in: 'query',
              description:
                'Batas akhir (rentang maksimal 5 tahun). Jika hanya tanggal (YYYY-MM-DD), bersifat inklusif hingga akhir hari tersebut (di-resolve ke 00:00:00+07:00 hari berikutnya). Jika menyertakan waktu, bersifat eksklusif [from, to).',
              schema: { type: 'string' },
              example: '2026-12-07',
            },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 }, example: 50 },
            { name: 'cursor', in: 'query', schema: { type: 'string' } },
            {
              name: 'payment_method',
              in: 'query',
              schema: { type: 'string', enum: ['ALL', 'TUNAI', 'QRIS', 'TRANSFER', 'LAINNYA', 'SPLIT'] },
              example: 'ALL',
            },
          ],
          responses: {
            '200': {
              description: 'Daftar transaksi lunas berhasil diambil.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/FinanceRevenueResponse' },
                },
              },
            },
            '401': {
              description: 'Kunci API tidak valid, kedaluwarsa, atau dicabut.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/FinanceErrorResponse' },
                },
              },
            },
            '403': {
              description: 'Kunci dikunci sementara, IP tidak diizinkan, atau scope kurang.',
            },
            '429': {
              description: 'Batas rate limit per menit terlampaui.',
            },
          },
        },
      },
    },
  };
}

export function buildPostmanCollection(baseUrl = getIntegrationBaseUrl()) {
  const testScript = [
    'pm.test("Status is 200", () => pm.response.to.have.status(200));',
    'pm.test("Response matches contract shape", () => {',
    '  const json = pm.response.json();',
    '  pm.expect(json).to.have.property("source_system", "pos-puri-donuts");',
    '  pm.expect(json).to.have.property("data");',
    '  pm.expect(json).to.have.property("summary");',
    '  pm.expect(json).to.have.property("pagination");',
    '});',
  ];

  return {
    info: {
      name: 'Puri Donuts POS — Finance Revenue API',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    variable: [
      { key: 'base_url', value: baseUrl },
      { key: 'api_key', value: '<KUNCI_API>' },
    ],
    auth: {
      type: 'bearer',
      bearer: [{ key: 'token', value: '{{api_key}}', type: 'string' }],
    },
    item: [
      {
        name: 'Get Revenue (Default)',
        event: [{ listen: 'test', script: { type: 'text/javascript', exec: testScript } }],
        request: {
          method: 'GET',
          header: [{ key: 'Accept', value: 'application/json' }],
          url: {
            raw: '{{base_url}}/api/integrations/finance/revenue?limit=100',
            host: ['{{base_url}}'],
            path: ['api', 'integrations', 'finance', 'revenue'],
            query: [{ key: 'limit', value: '100' }],
          },
        },
      },
      {
        name: 'Get Revenue (Single Day Inclusive + QRIS)',
        event: [{ listen: 'test', script: { type: 'text/javascript', exec: testScript } }],
        request: {
          method: 'GET',
          header: [{ key: 'Accept', value: 'application/json' }],
          url: {
            raw: '{{base_url}}/api/integrations/finance/revenue?from=2026-12-07&to=2026-12-07&payment_method=QRIS&limit=50',
            host: ['{{base_url}}'],
            path: ['api', 'integrations', 'finance', 'revenue'],
            query: [
              { key: 'from', value: '2026-12-07' },
              { key: 'to', value: '2026-12-07' },
              { key: 'payment_method', value: 'QRIS' },
              { key: 'limit', value: '50' },
            ],
          },
        },
      },
    ],
  };
}
