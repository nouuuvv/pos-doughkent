# Manual Verification — Settings > Integrasi (Prompt 25)

1. **Public Guide (logged out):**
   - Open an incognito window and visit `/developer/finance`.
   - Confirm the guide renders without login, shows `Mulai cepat`, `Kamus field`, and cURL/JS/Python samples.
   - Click **Unduh OpenAPI 3.1 (JSON)** (`/api/integrations/openapi.json`) and **Unduh Koleksi Postman v2.1** (`/api/integrations/postman.json`); confirm both download valid JSON.
   - Open `/api/integrations/finance/revenue` directly in the browser and confirm the friendly HTML 401 page (`"Endpoint ini membutuhkan kunci API"`) with a link to `/developer/finance`.

2. **Owner Management (`Settings > Integrasi`):**
   - Sign in as Owner, go to **Pengaturan > Integrasi**.
   - Click **Buat kunci**, enter name `"Finance Test"`, leave scope `"Baca transaksi lunas"`, expiry 90 hari, rate limit 60, click **Buat kunci**.
   - Confirm the one-time reveal dialog shows `pos_live_...`, copy it, and close the dialog (confirm plaintext is never shown again).
   - Paste the key into **Uji endpoint** and click **Kirim permintaan** → confirm **HTTP 200**, latency, `X-RateLimit` header, and JSON body.
   - Click **Kunci sementara** on the key, re-run **Uji endpoint** → confirm **HTTP 403** with the friendly Indonesian hint, and confirm the error row appears in **Riwayat permintaan** (and filters with **Hanya error**).
   - Click **Aktifkan**, then **Putar** (24 jam grace period), then **Cabut** → confirm confirm dialogs and status badges update cleanly.

3. **Playwright E2E (local):**
   ```bash
   npx playwright test e2e/integrations-api-keys.spec.ts
   ```
