'use client';

import * as React from 'react';
import { useCopyMorph } from './use-morph-status';
import {
  AlertTriangle,
  Copy,
  ExternalLink,
  KeyRound,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import {
  activateApiKeyAction,
  createApiKeyAction,
  getIntegrationsOverviewAction,
  revokeApiKeyAction,
  rotateApiKeyAction,
  setLegacyKeyEnabledAction,
  suspendApiKeyAction,
  type ApiKeyRequestLogRow,
  type ApiKeyRow,
} from '@/app/actions/api-keys';
import { API_KEY_SCOPES } from '@/lib/finance-integration/api-keys';
import { notify } from '@/lib/notify';
import { IntegrationsTestPanel } from './integrations-test-panel';

export function IntegrationsSection() {
  const [loading, setLoading] = React.useState(true);
  const [keys, setKeys] = React.useState<ApiKeyRow[]>([]);
  const [logs, setLogs] = React.useState<ApiKeyRequestLogRow[]>([]);
  const [legacyEnabled, setLegacyEnabled] = React.useState(true);
  const [legacyConfigured, setLegacyConfigured] = React.useState(false);
  const [errorsOnly, setErrorsOnly] = React.useState(false);

  // Create modal
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newExpiry, setNewExpiry] = React.useState<number | null>(90);
  const [newIps, setNewIps] = React.useState('');
  const [newRateLimit, setNewRateLimit] = React.useState(60);
  const [creating, setCreating] = React.useState(false);

  // One-time reveal
  const [revealedKey, setRevealedKey] = React.useState<string | null>(null);

  // Revoke / Legacy confirm
  const [revokeTarget, setRevokeTarget] = React.useState<ApiKeyRow | null>(null);
  const [rotateTarget, setRotateTarget] = React.useState<ApiKeyRow | null>(null);
  const [graceHours, setGraceHours] = React.useState<1 | 24 | 168>(24);
  const [legacyConfirmOpen, setLegacyConfirmOpen] = React.useState(false);

  const load = React.useCallback(async () => {
    const res = await getIntegrationsOverviewAction();
    if (res.success) {
      setKeys(res.data.keys);
      setLogs(res.data.logs);
      setLegacyEnabled(res.data.legacyKeyEnabled);
      setLegacyConfigured(res.data.legacyEnvConfigured);
    } else {
      notify.error(res.error);
    }
    setLoading(false);
  }, []);

  React.useEffect(() => {
    let active = true;
    const init = async () => {
      const res = await getIntegrationsOverviewAction();
      if (!active) return;
      if (res.success) {
        setKeys(res.data.keys);
        setLogs(res.data.logs);
        setLegacyEnabled(res.data.legacyKeyEnabled);
        setLegacyConfigured(res.data.legacyEnvConfigured);
      } else {
        notify.error(res.error);
      }
      setLoading(false);
    };
    void init();
    return () => {
      active = false;
    };
  }, []);

  const lastUsedKey = keys
    .filter((k) => k.last_used_at)
    .sort((a, b) => (b.last_used_at ?? '').localeCompare(a.last_used_at ?? ''))[0];

  const guideUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/developer/finance`
      : '/developer/finance';

  const handleCreate = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const res = await createApiKeyAction({
        name: newName,
        scopes: ['revenue:read'],
        expiryDays: newExpiry,
        ipAllowlistRaw: newIps,
        rateLimitPerMin: newRateLimit,
      });
      if (!res.success) {
        notify.error(res.error);
        return;
      }
      setCreateOpen(false);
      setNewName('');
      setNewIps('');
      setRevealedKey(res.data.plaintext);
      notify.success('Kunci API berhasil dibuat.');
      await load();
    } finally {
      setCreating(false);
    }
  };

  const handleRotate = async () => {
    if (!rotateTarget) return;
    const res = await rotateApiKeyAction({ id: rotateTarget.id, graceHours });
    if (!res.success) {
      notify.error(res.error);
      return;
    }
    setRotateTarget(null);
    setRevealedKey(res.data.plaintext);
    notify.success('Kunci diputar. Kunci lama tetap aktif selama masa transisi.');
    await load();
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    const res = await revokeApiKeyAction(revokeTarget.id);
    if (!res.success) {
      notify.error(res.error);
      return;
    }
    setRevokeTarget(null);
    notify.success('Kunci API dicabut.');
    await load();
  };

  const filteredLogs = errorsOnly ? logs.filter((l) => l.status_code >= 400) : logs;
  const keyNameById = new Map(keys.map((k) => [k.id, k.name]));
  const { copiedKey, copy } = useCopyMorph();

  if (loading) {
    return <div className="h-40 animate-pulse rounded-xl bg-subtle" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">Integrasi API Finance</h2>
          <p className="text-xs text-ink-muted">
            {lastUsedKey?.last_used_at
              ? `Terakhir dipakai ${new Date(lastUsedKey.last_used_at).toLocaleString('id-ID')} oleh ${lastUsedKey.name}`
              : 'Belum pernah dipakai'}
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="sm"
          icon={<Plus className="size-4" />}
          onClick={() => setCreateOpen(true)}
        >
          Buat kunci
        </Button>
      </div>

      {/* Legacy env key banner */}
      {legacyEnabled && legacyConfigured && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 bg-warning-soft p-3.5 text-xs text-warning">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0" />
            <span>Kunci lama (.env) masih aktif. Nonaktifkan setelah tim Finance pindah ke kunci baru.</span>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setLegacyConfirmOpen(true)}
          >
            Nonaktifkan kunci lama
          </Button>
        </div>
      )}

      {/* Panduan card */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">Panduan Developer</p>
          <p className="truncate font-mono text-xs text-ink-muted">{guideUrl}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={<Copy className="size-3.5" />}
            onClick={() => {
              copy(guideUrl, 'guide');
              notify.success('Tautan panduan disalin.');
            }}
          >
            {copiedKey === 'guide' ? 'Tersalin' : 'Salin'}
          </Button>
          <a
            href="/api/integrations/postman.json"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-subtle"
          >
            Postman
          </a>
          <a
            href="/api/integrations/openapi.json"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-subtle"
          >
            OpenAPI <ExternalLink className="size-3" />
          </a>
        </div>
      </section>

      {/* Keys list */}
      <section className="space-y-2.5">
        <h3 className="text-sm font-semibold text-ink">Kunci API</h3>
        {keys.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-surface py-10 text-center text-xs text-ink-muted">
            Belum ada kunci API. Klik &quot;Buat kunci&quot; untuk memulai.
          </div>
        ) : (
          <div className="divide-y divide-line rounded-xl border border-line bg-surface">
            {keys.map((k, idx) => {
              const isExpired = Boolean(k.expires_at && new Date(k.expires_at) <= new Date());
              const statusLabel =
                k.status === 'REVOKED'
                  ? 'Dicabut'
                  : k.status === 'SUSPENDED'
                    ? 'Dikunci'
                    : isExpired
                      ? 'Kedaluwarsa'
                      : 'Aktif';
              return (
                <div
                  key={k.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <KeyRound className="size-4 text-ink-muted" />
                      <span className="text-sm font-semibold text-ink">{k.name}</span>
                      <code className="rounded bg-subtle px-1.5 py-0.5 font-mono text-xs text-ink-muted">
                        {k.key_prefix}...
                      </code>
                      <Badge
                        tone={
                          statusLabel === 'Aktif'
                            ? 'success'
                            : statusLabel === 'Dikunci'
                              ? 'warning'
                              : 'danger'
                        }
                      >
                        {statusLabel}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-muted">
                      {k.rate_limit_per_min} req/menit · {k.request_count} permintaan
                      {k.expires_at
                        ? ` · Kedaluwarsa ${new Date(k.expires_at).toLocaleDateString('id-ID')}`
                        : ' · Tanpa batas'}
                    </p>
                  </div>

                  {k.status !== 'REVOKED' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {k.status === 'ACTIVE' ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={async () => {
                            const r = await suspendApiKeyAction(k.id);
                            if (r.success) {
                              notify.success('Kunci dikunci sementara.');
                              await load();
                            } else notify.error(r.error);
                          }}
                        >
                          Kunci sementara
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={async () => {
                            const r = await activateApiKeyAction(k.id);
                            if (r.success) {
                              notify.success('Kunci diaktifkan kembali.');
                              await load();
                            } else notify.error(r.error);
                          }}
                        >
                          Aktifkan
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        icon={<RefreshCw className="size-3.5" />}
                        onClick={() => setRotateTarget(k)}
                      >
                        Putar
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => setRevokeTarget(k)}
                      >
                        Cabut
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <IntegrationsTestPanel />

      {/* Request log */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink">Riwayat permintaan (50 terakhir)</h3>
          <label className="flex items-center gap-2 text-xs text-ink-muted">
            <input
              type="checkbox"
              checked={errorsOnly}
              onChange={(e) => setErrorsOnly(e.target.checked)}
              className="rounded border-line accent-accent"
            />
            Hanya error
          </label>
        </div>
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-subtle text-ink-muted">
              <tr>
                <th className="px-3 py-2">Waktu</th>
                <th className="px-3 py-2">Kunci</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Error</th>
                <th className="px-3 py-2">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-ink-muted">
                    Belum ada riwayat permintaan.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((l, idx) => (
                  <tr
                    key={l.id}
                    style={idx < 8 ? ({ '--stagger-index': idx } as React.CSSProperties) : undefined}
                    className={idx < 8 ? 'animate-stagger-in' : ''}
                  >
                    <td className="px-3 py-2 text-ink-muted">
                      {new Date(l.at).toLocaleString('id-ID')}
                    </td>
                    <td className="px-3 py-2 font-medium text-ink">
                      {l.key_id ? keyNameById.get(l.key_id) || 'Kunci dihapus' : 'Tidak dikenal / Env'}
                    </td>
                    <td className="px-3 py-2 font-mono">{l.status_code}</td>
                    <td className="px-3 py-2 font-mono text-ink-muted">
                      {l.error_code || '-'}
                      {l.status_code >= 400 && l.request_id && (
                        <span className="block text-[10px] text-ink-muted">
                          ID: {l.request_id}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono text-ink-muted">{l.ip || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Create Key Dialog */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Buat kunci API baru"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" isLoading={creating} onClick={() => void handleCreate()}>
              Buat kunci
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">Nama kunci *</label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Contoh: Server Finance Produksi"
              className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">Izin (Scope)</label>
            {API_KEY_SCOPES.map((s) => (
              <label key={s.key} className="flex items-center gap-2 text-xs text-ink">
                <input type="checkbox" checked readOnly className="accent-accent" />
                {s.label} ({s.key})
              </label>
            ))}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">Masa berlaku</label>
            <select
              value={newExpiry === null ? 'none' : String(newExpiry)}
              onChange={(e) =>
                setNewExpiry(e.target.value === 'none' ? null : Number(e.target.value))
              }
              className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
            >
              <option value="30">30 hari</option>
              <option value="90">90 hari</option>
              <option value="365">1 tahun</option>
              <option value="none">Tanpa batas</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">
              Daftar IP diizinkan (opsional, 1 per baris)
            </label>
            <textarea
              rows={2}
              value={newIps}
              onChange={(e) => setNewIps(e.target.value)}
              placeholder="203.0.113.10"
              className="w-full rounded-lg border border-line bg-surface p-2.5 font-mono text-xs text-ink"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">Batas request / menit</label>
            <input
              type="number"
              min={10}
              max={600}
              value={newRateLimit}
              onChange={(e) => setNewRateLimit(Number(e.target.value) || 60)}
              className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm tabular-nums text-ink"
            />
          </div>
        </div>
      </Dialog>

      {/* One-time reveal Dialog */}
      <Dialog
        open={Boolean(revealedKey)}
        onClose={() => setRevealedKey(null)}
        title="Simpan kunci API Anda"
        size="sm"
        footer={
          <Button variant="primary" onClick={() => setRevealedKey(null)}>
            Saya sudah menyimpannya
          </Button>
        }
      >
        <div className="space-y-3">
          <p className="rounded-lg bg-warning-soft px-3 py-2 text-xs font-medium text-warning">
            Kunci ini hanya tampil sekali. Salin dan simpan di tempat aman.
          </p>
          <code className="block break-all rounded-lg border border-line bg-subtle p-3 font-mono text-xs text-ink">
            {revealedKey}
          </code>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={<Copy className="size-3.5" />}
              onClick={() => {
                if (revealedKey) copy(revealedKey, 'revealed-key');
                notify.success('Kunci API disalin.');
              }}
            >
              {copiedKey === 'revealed-key' ? 'Tersalin' : 'Salin'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                if (revealedKey) {
                  copy(`POS_FINANCE_API_KEY="${revealedKey}"`, 'env-snippet');
                }
                notify.success('Snippet .env disalin.');
              }}
            >
              {copiedKey === 'env-snippet' ? 'Tersalin' : 'Salin .env snippet'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Rotate Dialog */}
      <Dialog
        open={Boolean(rotateTarget)}
        onClose={() => setRotateTarget(null)}
        title="Putar kunci API?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRotateTarget(null)}>
              Batal
            </Button>
            <Button variant="primary" onClick={() => void handleRotate()}>
              Putar kunci
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-ink-muted">
            Kunci baru akan dibuat dengan pengaturan sama. Kunci lama tetap aktif selama masa transisi:
          </p>
          <select
            value={graceHours}
            onChange={(e) => setGraceHours(Number(e.target.value) as 1 | 24 | 168)}
            className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
          >
            <option value={1}>1 jam</option>
            <option value={24}>24 jam</option>
            <option value={168}>7 hari</option>
          </select>
        </div>
      </Dialog>

      {/* Revoke Dialog */}
      <Dialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title="Cabut kunci API?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRevokeTarget(null)}>
              Batal
            </Button>
            <Button variant="danger" onClick={() => void handleRevoke()}>
              Cabut permanen
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          Tindakan ini tidak dapat dibatalkan. Semua permintaan menggunakan{' '}
          <strong>{revokeTarget?.name}</strong> akan langsung ditolak.
        </p>
      </Dialog>

      {/* Disable Legacy Key Confirm */}
      <Dialog
        open={legacyConfirmOpen}
        onClose={() => setLegacyConfirmOpen(false)}
        title="Nonaktifkan kunci lama (.env)?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setLegacyConfirmOpen(false)}>
              Batal
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                const r = await setLegacyKeyEnabledAction(false);
                if (r.success) {
                  setLegacyEnabled(false);
                  setLegacyConfirmOpen(false);
                  notify.success('Kunci lama (.env) dinonaktifkan.');
                } else notify.error(r.error);
              }}
            >
              Nonaktifkan
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          Pastikan backend Finance sudah menggunakan kunci API terkelola sebelum menonaktifkan kunci lama.
        </p>
      </Dialog>
    </div>
  );
}
