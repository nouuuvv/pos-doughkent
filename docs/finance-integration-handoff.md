# Finance Revenue Integration — External Developer Handoff

Read-only API for syncing settled (`PAID`) POS orders into the Finance backend.

- **Production Base URL:** `https://<POS_PRODUCTION_DOMAIN>`
- **Interactive Spec & Collection:**
  - OpenAPI 3.1: `GET https://<POS_PRODUCTION_DOMAIN>/api/integrations/openapi.json`
  - Postman v2.1: `GET https://<POS_PRODUCTION_DOMAIN>/api/integrations/postman.json`
  - Public Sample Endpoint (no key required): `GET https://<POS_PRODUCTION_DOMAIN>/api/integrations/finance/revenue-sample`

## Authentication

Send your managed API key (`pos_live_...`, issued in **Pengaturan > Integrasi**) in the `Authorization` header from your **backend server only** (never in browser code or query strings):

```http
Authorization: Bearer <API_KEY>
```

## Example Request (`curl`)

```bash
curl -sS "https://<POS_PRODUCTION_DOMAIN>/api/integrations/finance/revenue?from=2026-12-07&to=2026-12-07&limit=50&payment_method=ALL" \
  -H "Authorization: Bearer <API_KEY>" \
  -H "Accept: application/json"
```

- Date-only `from=YYYY-MM-DD` resolves to `00:00:00+07:00` (WIB).
- Date-only `to=YYYY-MM-DD` is **inclusive** (resolves to `00:00:00+07:00` of the next day).
- Explicit datetimes use half-open `[from, to)` semantics.

## Error Codes

All error responses include `error.code`, `error.message`, `error.hint`, `error.docs_url`, `error.request_id` (also in `X-Request-Id`), and `error.timestamp`.

| HTTP | `error.code` | Cause & Fix |
|---|---|---|
| `400` | `INVALID_PARAMETER` / `INVALID_CURSOR` | Invalid `from`/`to` format, `limit` outside `1..100`, range > 5 years, or tampered cursor. Check `error.details`. |
| `401` | `UNAUTHORIZED` | Missing/malformed `Authorization: Bearer` header, unknown, expired, or revoked key. Includes `WWW-Authenticate: Bearer`. |
| `403` | `FORBIDDEN` | Key is suspended, caller IP is not in allowlist, or key lacks `revenue:read` scope. |
| `429` | `RATE_LIMIT_EXCEEDED` | Per-key per-minute quota exceeded. Respect `Retry-After` and `X-RateLimit-*` headers. |
| `500` | `INTERNAL_SERVER_ERROR` | Server-side error. Report `error.request_id` to the POS admin. |

## Pagination with `next_cursor`

Wide date ranges (up to 5 years) are supported without a cursor on the first page. Note that `summary` totals are **per-page (per batch)**, not across the entire date range — sum across all pages or aggregate `data` items if you need full-range totals.

Keep `from`, `to`, and `payment_method` identical across pages; pass `pagination.next_cursor` until `pagination.has_more` is `false`:

```js
let cursor = null;
const records = [];
do {
  const url = new URL('https://<POS_PRODUCTION_DOMAIN>/api/integrations/finance/revenue');
  url.searchParams.set('from', '2026-12-01');
  url.searchParams.set('to', '2026-12-07');
  url.searchParams.set('limit', '50');
  if (cursor) url.searchParams.set('cursor', cursor);

  const res = await fetch(url, { headers: { Authorization: `Bearer ${process.env.POS_FINANCE_API_KEY}` } });
  if (!res.ok) throw new Error(await res.text());
  const body = await res.json();
  records.push(...body.data);
  cursor = body.pagination.has_more ? body.pagination.next_cursor : null;
} while (cursor);
```

## Running the Live Verification Script

```bash
BASE_URL="https://<POS_PRODUCTION_DOMAIN>" API_KEY="pos_live_..." node scripts/verify-finance-api.mjs
```
