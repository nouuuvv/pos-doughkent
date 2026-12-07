'use client';

import * as React from 'react';
import { Copy, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { notify } from '@/lib/notify';
import { validateTestPanelInputs } from '@/lib/finance-integration/test-panel-validation';

export function IntegrationsTestPanel() {
  const [apiKey, setApiKey] = React.useState('');
  const [from, setFrom] = React.useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [to, setTo] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [limit, setLimit] = React.useState('20');
  const [paymentMethod, setPaymentMethod] = React.useState('ALL');
  const [running, setRunning] = React.useState(false);
  const [result, setResult] = React.useState<{
    status: number;
    latencyMs: number;
    rateLimit: string | null;
    remaining: string | null;
    requestId: string | null;
    body: string;
    hint?: string;
    details?: Array<{ field: string; received: string; expected: string; example: string }>;
  } | null>(null);

  const queryStr = new URLSearchParams({
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(limit ? { limit } : {}),
    ...(paymentMethod ? { payment_method: paymentMethod } : {}),
  }).toString();

  const maskedKey = apiKey
    ? `${apiKey.slice(0, 12)}...`
    : '<KUNCI_API>';

  const curlCmd = `curl -sS "${typeof window !== 'undefined' ? window.location.origin : ''}/api/integrations/finance/revenue?${queryStr}" \\\n  -H "Authorization: Bearer ${maskedKey}" \\\n  -H "Accept: application/json"`;

  const preflight = validateTestPanelInputs({ from, to, limit });

  const handleSend = async () => {
    if (running || !preflight.valid) return;
    setRunning(true);
    const start = performance.now();
    try {
      const res = await fetch(`/api/integrations/finance/revenue?${queryStr}`, {
        headers: {
          Accept: 'application/json',
          ...(apiKey.trim() ? { Authorization: `Bearer ${apiKey.trim()}` } : {}),
        },
      });
      const latencyMs = Math.round(performance.now() - start);
      const text = await res.text();
      let pretty = text;
      let hint: string | undefined;
      let details:
        | Array<{ field: string; received: string; expected: string; example: string }>
        | undefined;
      try {
        const parsed = JSON.parse(text);
        pretty = JSON.stringify(parsed, null, 2);
        hint = parsed?.error?.hint;
        details = Array.isArray(parsed?.error?.details) ? parsed.error.details : undefined;
      } catch {
        // raw text
      }
      setResult({
        status: res.status,
        latencyMs,
        rateLimit: res.headers.get('x-ratelimit-limit'),
        remaining: res.headers.get('x-ratelimit-remaining'),
        requestId: res.headers.get('x-request-id'),
        body: pretty,
        hint,
        details,
      });
    } catch {
      notify.error('Gagal menghubungi endpoint.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="space-y-4 rounded-xl border border-line bg-surface p-4">
      <div>
        <h3 className="text-sm font-semibold text-ink">Uji endpoint</h3>
        <p className="text-xs text-ink-muted">
          Tempel kunci API untuk menguji respons langsung dari browser (kunci tidak disimpan).
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-ink">Kunci API</label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="pos_live_..."
            className="h-10 w-full rounded-lg border border-line bg-surface px-3 font-mono text-xs text-ink focus:border-accent focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-ink">Dari</label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="h-10 w-full rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-ink">Sampai</label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="h-10 w-full rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-ink">Metode</label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="h-10 w-full rounded-lg border border-line bg-surface px-2.5 text-xs text-ink"
          >
            <option value="ALL">Semua</option>
            <option value="TUNAI">Tunai</option>
            <option value="QRIS">QRIS</option>
            <option value="TRANSFER">Transfer</option>
            <option value="LAINNYA">Lainnya</option>
          </select>
        </div>
      </div>

      {!preflight.valid && preflight.error && (
        <p className="rounded-lg bg-warning-soft px-3 py-2 text-xs font-medium text-warning">
          {preflight.error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="primary"
          size="sm"
          isLoading={running}
          disabled={!preflight.valid}
          icon={<Play className="size-3.5" />}
          onClick={() => void handleSend()}
        >
          Kirim permintaan
        </Button>
        <input
          type="number"
          min={1}
          max={100}
          aria-label="Limit"
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
          className="h-9 w-20 rounded-lg border border-line bg-surface px-2.5 text-xs tabular-nums text-ink"
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          icon={<Copy className="size-3.5" />}
          onClick={() => {
            void navigator.clipboard.writeText(curlCmd);
            notify.success('Perintah cURL disalin.');
          }}
        >
          Salin cURL
        </Button>
      </div>

      {result && (
        <div className="space-y-2 rounded-lg border border-line bg-subtle p-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span
              className={`font-mono font-semibold ${
                result.status >= 200 && result.status < 300 ? 'text-success' : 'text-danger'
              }`}
            >
              HTTP {result.status}
            </span>
            <span className="text-ink-muted">{result.latencyMs} ms</span>
            {result.rateLimit && (
              <span className="text-ink-muted">
                Rate limit: {result.remaining}/{result.rateLimit}
              </span>
            )}
            {result.requestId && (
              <span className="font-mono text-ink-muted">ID: {result.requestId.slice(0, 8)}</span>
            )}
          </div>
          {result.hint && (
            <div className="space-y-1 rounded-md bg-warning-soft px-2.5 py-2 text-xs text-warning">
              <p className="font-medium">{result.hint}</p>
              {result.details?.map((d, i) => (
                <p key={i} className="font-mono text-[11px]">
                  {d.field}: diterima &quot;{d.received}&quot; — diharapkan {d.expected} (mis. {d.example})
                </p>
              ))}
            </div>
          )}
          <details open>
            <summary className="cursor-pointer text-xs font-medium text-ink">
              Respons JSON
            </summary>
            <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-surface p-3 font-mono text-[11px] text-ink">
              {result.body}
            </pre>
          </details>
        </div>
      )}
    </section>
  );
}
