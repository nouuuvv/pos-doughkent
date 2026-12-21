import * as React from 'react';
import type { Metadata } from 'next';
import { getIntegrationBaseUrl } from '@/lib/finance-integration/openapi';

export const metadata: Metadata = {
  title: 'Panduan Developer — Finance Revenue API',
  robots: { index: false, follow: false },
};

export default function FinanceDeveloperGuidePage() {
  const baseUrl = getIntegrationBaseUrl();
  const isLocalhost = /localhost|127\.0\.0\.1/.test(baseUrl);
  const endpoint = `${baseUrl}/api/integrations/finance/revenue`;

  const curlSample = `curl -sS "${endpoint}?from=2026-12-01&to=2026-12-07&limit=100" \\
  -H "Authorization: Bearer <KUNCI_API>" \\
  -H "Accept: application/json"`;

  const jsSample = `let cursor = null;
const all = [];
do {
  const url = new URL("${endpoint}");
  url.searchParams.set("from", "2026-12-01");
  url.searchParams.set("to", "2026-12-07");
  url.searchParams.set("limit", "100");
  if (cursor) url.searchParams.set("cursor", cursor);
  const res = await fetch(url, {
    headers: { Authorization: "Bearer <KUNCI_API>" },
  });
  if (!res.ok) throw new Error(await res.text());
  const data = await res.json();
  all.push(...data.transactions);
  cursor = data.pagination.next_cursor;
} while (cursor);`;

  const pySample = `import requests

cursor = None
all_rows = []
while True:
    params = {"from": "2026-12-01", "to": "2026-12-07", "limit": 100}
    if cursor:
        params["cursor"] = cursor
    r = requests.get(
        "${endpoint}",
        params=params,
        headers={"Authorization": "Bearer <KUNCI_API>"},
        timeout=15,
    )
    r.raise_for_status()
    data = r.json()
    all_rows.extend(data["transactions"])
    cursor = data["pagination"]["next_cursor"]
    if not cursor:
        break`;

  return (
    <main className="min-h-dvh bg-bg px-4 py-8 text-ink md:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <header className="space-y-2 border-b border-line pb-6">
          <p className="text-xs font-semibold text-accent">Puri Donuts POS · API v1.3</p>
          <h1 className="text-3xl font-bold text-ink">Panduan Integrasi Finance Revenue</h1>
          <p className="text-sm text-ink-muted">
            Endpoint read-only untuk menyinkronkan transaksi lunas (PAID) ke sistem Finance. Zona
            waktu: <code className="font-mono">Asia/Jakarta</code>.
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <a
              href="/api/integrations/openapi.json"
              className="inline-flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-medium text-on-accent hover:bg-accent/90"
            >
              Unduh OpenAPI 3.1 (JSON)
            </a>
            <a
              href="/api/integrations/postman.json"
              className="inline-flex h-10 items-center rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-subtle"
            >
              Unduh Koleksi Postman v2.1
            </a>
          </div>
          {isLocalhost && (
            <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
              Catatan: Base URL saat ini menggunakan <code>{baseUrl}</code> (localhost) yang tidak
              dapat diakses dari mesin lain.
            </p>
          )}
        </header>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ink">Mulai cepat</h2>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-muted">
            <li>Minta kunci API (<code className="font-mono">pos_live_...</code>) ke Owner POS di menu Pengaturan &gt; Integrasi.</li>
            <li>Panggil <code className="font-mono">GET {endpoint}</code> dari backend Finance dengan header <code className="font-mono">Authorization: Bearer &lt;KUNCI_API&gt;</code>.</li>
            <li>Iterasi menggunakan <code className="font-mono">pagination.next_cursor</code> sampai <code className="font-mono">null</code>.</li>
          </ol>
        </section>

        <section className="space-y-2 rounded-xl border border-line bg-surface p-4">
          <h2 className="text-base font-semibold text-ink">Autentikasi & keamanan</h2>
          <p className="text-sm text-ink-muted">
            Seluruh panggilan <strong>wajib berasal dari backend server</strong>. Jangan pernah
            menyimpan atau mengirim kunci API di kode browser atau query string URL.
          </p>
        </section>

        <section className="space-y-2 rounded-xl border border-line bg-surface p-4">
          <h2 className="text-base font-semibold text-ink">Format tanggal (from &amp; to)</h2>
          <p className="text-xs text-ink-muted">
            Contoh valid: <code className="font-mono">2026-12-07</code> (00:00:00 WIB),{' '}
            <code className="font-mono">2026-12-07T08:00:00+07:00</code> (tulis <code>+</code>{' '}
            sebagai <code>%2B</code> di URL), atau{' '}
            <code className="font-mono">2026-12-07T00:00:00Z</code>.
          </p>
          <p className="text-xs text-ink-muted">
            Kesalahan umum: <code className="font-mono">07/12/2026</code> (bukan ISO 8601),{' '}
            <code className="font-mono">2026-02-30</code> (tanggal tidak ada), atau rentang &gt; 5
            tahun. Catatan: field <code className="font-mono">summary</code> adalah total per
            halaman (per batch).
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ink">Kamus field ringkasan</h2>
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-subtle text-xs text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5">Field</th>
                  <th className="px-4 py-2.5">Penjelasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                <tr><td className="px-4 py-2 font-mono text-xs">gross_sales</td><td className="px-4 py-2 text-ink-muted">Total penjualan kotor sebelum diskon dan pajak.</td></tr>
                <tr><td className="px-4 py-2 font-mono text-xs">discount</td><td className="px-4 py-2 text-ink-muted">Total potongan harga yang diterapkan.</td></tr>
                <tr><td className="px-4 py-2 font-mono text-xs">net_sales</td><td className="px-4 py-2 text-ink-muted">Penjualan bersih (gross_sales - discount).</td></tr>
                <tr><td className="px-4 py-2 font-mono text-xs">tax</td><td className="px-4 py-2 text-ink-muted">PPN / pajak yang dipungut (liabilitas pajak, bukan revenue).</td></tr>
                <tr><td className="px-4 py-2 font-mono text-xs">total_paid</td><td className="px-4 py-2 text-ink-muted">Total uang yang dibayarkan pelanggan (net_sales + tax).</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-ink">Contoh kode</h2>
          <div className="space-y-3">
            <div>
              <h3 className="mb-1 text-xs font-semibold text-ink-muted">cURL</h3>
              <pre className="overflow-x-auto rounded-xl border border-line bg-surface p-4 font-mono text-xs text-ink">{curlSample}</pre>
            </div>
            <div>
              <h3 className="mb-1 text-xs font-semibold text-ink-muted">JavaScript (fetch + cursor loop)</h3>
              <pre className="overflow-x-auto rounded-xl border border-line bg-surface p-4 font-mono text-xs text-ink">{jsSample}</pre>
            </div>
            <div>
              <h3 className="mb-1 text-xs font-semibold text-ink-muted">Python (requests + cursor loop)</h3>
              <pre className="overflow-x-auto rounded-xl border border-line bg-surface p-4 font-mono text-xs text-ink">{pySample}</pre>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
