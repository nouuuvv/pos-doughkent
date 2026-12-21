'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  MessageCircle,
  Play,
  Printer,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useStoreSettings } from '@/context/store-settings-context';
import {
  aggregateProductionRecap,
  buildProductionRecapText,
  getCapacityTone,
} from '@/lib/preorders/recap';
import { setFulfillmentStatusRpc } from '@/lib/services/preorder-service';
import { notify } from '@/lib/notify';
import type { Order } from '@/types';

function offsetDateStr(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

function formatRecapDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  });
}

interface ProductionRecapTabProps {
  orders: Order[];
  canManage: boolean;
  onBulkStarted: (orderIds: string[]) => void;
}

export function ProductionRecapTab({
  orders,
  canManage,
  onBulkStarted,
}: ProductionRecapTabProps) {
  const settings = useStoreSettings();
  const [date, setDate] = React.useState<string>(() => offsetDateStr(0));
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({});
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [starting, setStarting] = React.useState(false);

  const today = offsetDateStr(0);
  const tomorrow = offsetDateStr(1);
  const dayAfter = offsetDateStr(2);

  const recap = React.useMemo(
    () => aggregateProductionRecap(orders, date),
    [orders, date]
  );

  const dailyCapacity = settings?.preorder_config?.daily_capacity ?? 0;
  const tone = getCapacityTone(recap.totalPcs, dailyCapacity);
  const pct = dailyCapacity > 0 ? Math.min(100, Math.round((recap.totalPcs / dailyCapacity) * 100)) : 0;
  const dateLabel = formatRecapDate(date);
  const recapText = buildProductionRecapText(dateLabel, recap.items, recap.totalPcs);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(recapText);
      notify.success('Rekap produksi disalin.');
    } catch {
      notify.error('Gagal menyalin rekap.');
    }
  };

  const handleBulkStart = async () => {
    if (starting || recap.baruOrderIds.length === 0) return;
    setStarting(true);
    try {
      for (const id of recap.baruOrderIds) {
        await setFulfillmentStatusRpc(id, 'DIPRODUKSI');
      }
      onBulkStarted(recap.baruOrderIds);
      notify.success(`${recap.baruOrderIds.length} pesanan masuk tahap Diproduksi.`);
      setConfirmOpen(false);
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Gagal memulai produksi.');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Date selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { label: 'Hari ini', val: today },
            { label: 'Besok', val: tomorrow },
            { label: 'Lusa', val: dayAfter },
          ].map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => setDate(c.val)}
              className={`h-9 rounded-full border px-3 text-xs font-medium transition-colors ${
                date === c.val
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-line bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              {c.label}
            </button>
          ))}
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-9 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && recap.baruOrderIds.length > 0 && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              icon={<Play className="size-3.5" />}
              onClick={() => setConfirmOpen(true)}
            >
              Mulai produksi semua ({recap.baruOrderIds.length})
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={<Printer className="size-3.5" />}
            onClick={() => window.print()}
          >
            Cetak rekap
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={<Copy className="size-3.5" />}
            onClick={() => void handleCopy()}
          >
            Salin teks
          </Button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(recapText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-subtle"
          >
            <MessageCircle className="size-3.5 text-success" />
            Bagikan ke WhatsApp
          </a>
        </div>
      </div>

      {/* Header total & capacity bar */}
      <div className="rounded-xl border border-line bg-surface p-4 space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <p className="text-xs text-ink-muted">Rekap produksi · {dateLabel}</p>
            <p className="mt-0.5 text-2xl font-bold tabular-nums text-ink">
              Total {recap.totalPcs} pcs
            </p>
          </div>
          {dailyCapacity > 0 && (
            <span
              className={`text-sm font-semibold tabular-nums ${
                tone === 'danger'
                  ? 'text-danger'
                  : tone === 'warning'
                    ? 'text-warning'
                    : 'text-ink-muted'
              }`}
            >
              {recap.totalPcs} / {dailyCapacity} pcs
            </span>
          )}
        </div>

        {dailyCapacity > 0 && (
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-subtle">
            <div
              style={{ width: `${pct}%` }}
              className={`h-full rounded-full transition-all ${
                tone === 'danger'
                  ? 'bg-danger'
                  : tone === 'warning'
                    ? 'bg-warning'
                    : 'bg-accent'
              }`}
            />
          </div>
        )}
      </div>

      {/* Product list */}
      {recap.items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-surface py-12 text-center">
          <p className="text-sm text-ink-muted">
            Belum ada pesanan yang perlu diproduksi untuk {dateLabel}.
          </p>
          <Link
            href="/pos"
            className="mt-3 inline-flex h-9 items-center rounded-lg bg-accent px-4 text-xs font-medium text-on-accent hover:bg-accent/90"
          >
            Buat pesanan
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-line rounded-xl border border-line bg-surface">
          {recap.items.map((item) => {
            const key = item.productId || item.productName;
            const isOpen = Boolean(expanded[key]);
            return (
              <div key={key} className="p-4">
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => ({ ...prev, [key]: !isOpen }))}
                  className="flex w-full items-center justify-between gap-3 text-left"
                >
                  <div className="flex items-center gap-3">
                    {isOpen ? (
                      <ChevronDown className="size-4 text-ink-muted" />
                    ) : (
                      <ChevronRight className="size-4 text-ink-muted" />
                    )}
                    <div className="flex size-10 items-center justify-center rounded-lg bg-subtle text-xs font-semibold text-ink-muted">
                      {item.productName.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-semibold text-ink">{item.productName}</p>
                      <p className="text-xs text-ink-muted">{item.orders.length} pesanan</p>
                    </div>
                  </div>
                  <p className="text-2xl font-bold tabular-nums text-ink">
                    {item.totalQuantity} <span className="text-sm font-normal text-ink-muted">pcs</span>
                  </p>
                </button>

                {isOpen && (
                  <div className="mt-3 space-y-1.5 border-t border-line pt-3 pl-9">
                    {item.orders.map((ref, idx) => (
                      <div
                        key={`${ref.orderId}-${idx}`}
                        className="flex items-center justify-between text-xs text-ink-muted"
                      >
                        <span>
                          <strong className="text-ink">{ref.customerName}</strong> ({ref.orderNumber}) ·{' '}
                          {formatTime(ref.scheduledAt)}
                        </span>
                        <span className="font-semibold tabular-nums text-ink">{ref.quantity} pcs</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Mulai produksi semua?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={starting}>
              Batal
            </Button>
            <Button variant="primary" isLoading={starting} onClick={() => void handleBulkStart()}>
              Mulai produksi
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          {recap.baruOrderIds.length} pesanan berstatus <strong>Baru</strong> pada {dateLabel} akan
          diubah ke <strong>Diproduksi</strong>.
        </p>
      </Dialog>
    </div>
  );
}
