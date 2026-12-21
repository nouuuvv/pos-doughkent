'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ClipboardList, Search, Truck, Store } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useUser } from '@/context/user-context';
import { can } from '@/lib/auth/permissions';
import { usePrintReceipt } from '@/components/receipt/print-receipt';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import {
  FULFILLMENT_STATUS_LABELS,
  getPrimaryAction,
} from '@/lib/preorders/status';
import {
  mapRawOrderToOrder,
  setFulfillmentStatusRpc,
} from '@/lib/services/preorder-service';
import { notify } from '@/lib/notify';
import type { FulfillmentStatus, HandoverType, Order } from '@/types';
import { PreorderDetailSheet } from './preorder-detail-sheet';
import { PreorderSettleDialog } from './preorder-settle-dialog';
import { ProductionRecapTab } from './production-recap-tab';
import { DeliveriesTab } from './deliveries-tab';

type TabKey = 'today' | 'tomorrow' | 'upcoming' | 'done' | 'all' | 'recap' | 'deliveries';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'today', label: 'Hari ini' },
  { key: 'tomorrow', label: 'Besok' },
  { key: 'upcoming', label: 'Mendatang' },
  { key: 'done', label: 'Selesai' },
  { key: 'all', label: 'Semua' },
  { key: 'recap', label: 'Rekap Produksi' },
  { key: 'deliveries', label: 'Antaran' },
];

const STATUS_DOT: Record<FulfillmentStatus, string> = {
  BARU: 'bg-warning',
  DIPRODUKSI: 'bg-accent',
  SIAP: 'bg-success',
  DIKIRIM: 'bg-accent',
  SELESAI: 'bg-ink-muted',
};

function toJakartaDateStr(iso?: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

function formatDateHeading(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatTime(iso?: string | null): string {
  if (!iso) return '--:--';
  return new Date(iso).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  });
}

export function PreordersView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { role, permissions } = useUser();
  const { printReceipt } = usePrintReceipt();
  const canManage = can(role, 'preorders.manage', permissions);

  const [orders, setOrders] = React.useState<Order[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [tab, setTab] = React.useState<TabKey>('today');
  const [unpaidOnly, setUnpaidOnly] = React.useState(false);
  const [handoverFilter, setHandoverFilter] = React.useState<'ALL' | HandoverType>('ALL');
  const [search, setSearch] = React.useState('');
  const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
  const [settleTarget, setSettleTarget] = React.useState<Order | null>(null);

  React.useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const supabase = createClient();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data, error } = await (supabase.from('orders') as any)
          .select('*, order_items(*), payments(*)')
          .eq('fulfillment_type', 'PREORDER')
          .neq('payment_status', 'VOID')
          .order('scheduled_at', { ascending: true })
          .limit(200);
        if (error) throw error;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if (active) setOrders(((data as any[]) ?? []).map(mapRawOrderToOrder));
      } catch (err) {
        if (active) notify.error(err instanceof Error ? err.message : 'Gagal memuat daftar pesanan.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  // Deep link ?order=<id>
  const orderParam = searchParams.get('order');
  const activeOrder =
    selectedOrder ?? (orderParam ? orders.find((o) => o.id === orderParam) ?? null : null);

  const closeDetail = () => {
    setSelectedOrder(null);
    if (orderParam) router.replace('/preorders', { scroll: false });
  };

  const todayStr = toJakartaDateStr(new Date().toISOString());
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowStr = toJakartaDateStr(tomorrowDate.toISOString());

  // Stats
  const todayOrders = orders.filter((o) => toJakartaDateStr(o.scheduledAt) === todayStr);
  const todayAntar = todayOrders.filter((o) => o.handoverType === 'ANTAR').length;
  const todayAmbil = todayOrders.filter((o) => o.handoverType === 'AMBIL').length;
  const unpaidOrders = orders.filter((o) => o.paymentStatus === 'UNPAID');
  const unpaidTotal = unpaidOrders.reduce((s, o) => s + o.totalAmount, 0);
  const needProdPcs = orders
    .filter((o) => o.fulfillmentStatus === 'BARU' || o.fulfillmentStatus === 'DIPRODUKSI')
    .reduce(
      (s, o) =>
        s +
        o.items
          .filter((it) => it.itemType !== 'DELIVERY_FEE')
          .reduce((q, it) => q + it.quantity, 0),
      0
    );

  // Filtered list
  const filtered = orders.filter((o) => {
    const d = toJakartaDateStr(o.scheduledAt);
    if (tab === 'today' && d !== todayStr) return false;
    if (tab === 'tomorrow' && d !== tomorrowStr) return false;
    if (tab === 'upcoming' && d <= tomorrowStr) return false;
    if (tab === 'done' && o.fulfillmentStatus !== 'SELESAI') return false;
    if (unpaidOnly && o.paymentStatus !== 'UNPAID') return false;
    if (handoverFilter !== 'ALL' && o.handoverType !== handoverFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${o.customerName} ${o.orderNumber} ${o.customerPhone ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Group by date
  const grouped = React.useMemo(() => {
    const map = new Map<string, Order[]>();
    for (const o of filtered) {
      const key = toJakartaDateStr(o.scheduledAt) || 'Tanpa tanggal';
      const arr = map.get(key) ?? [];
      arr.push(o);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const handleTransition = async (
    order: Order,
    nextStatus: FulfillmentStatus,
    allowUnpaid = false
  ) => {
    const prevOrders = orders;
    setOrders((list) =>
      list.map((o) => (o.id === order.id ? { ...o, fulfillmentStatus: nextStatus } : o))
    );
    if (selectedOrder?.id === order.id) {
      setSelectedOrder({ ...order, fulfillmentStatus: nextStatus });
    }
    try {
      await setFulfillmentStatusRpc(order.id, nextStatus, allowUnpaid);
      notify.success(`Status ${order.orderNumber} → ${FULFILLMENT_STATUS_LABELS[nextStatus]}.`);
    } catch (err) {
      setOrders(prevOrders);
      if (selectedOrder?.id === order.id) setSelectedOrder(order);
      notify.error(err instanceof Error ? err.message : 'Gagal memperbarui status.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">Pesanan</h1>
          <p className="text-sm text-ink-muted">Jadwal produksi, pengiriman, dan pelunasan pre-order.</p>
        </div>
      </div>

      {/* Stat strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs font-medium text-ink-muted">Hari ini</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-ink">{todayOrders.length}</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {todayAntar} antar · {todayAmbil} ambil
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs font-medium text-ink-muted">Belum dibayar</p>
          <Money value={unpaidTotal} className="mt-1 block text-2xl font-bold text-ink" />
          <p className="mt-0.5 text-xs text-ink-muted">{unpaidOrders.length} pesanan</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs font-medium text-ink-muted">Perlu diproduksi</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-ink">{needProdPcs} pcs</p>
          <p className="mt-0.5 text-xs text-ink-muted">Status Baru & Diproduksi</p>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line pb-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === t.key
                  ? 'bg-accent text-on-accent'
                  : 'text-ink-muted hover:bg-subtle hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab !== 'recap' && tab !== 'deliveries' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari pelanggan, nomor pesanan, atau HP..."
                className="h-9 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-sm text-ink focus:border-accent focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setUnpaidOnly((v) => !v)}
              className={`h-9 rounded-lg border px-3 text-xs font-medium transition-colors ${
                unpaidOnly
                  ? 'border-warning bg-warning-soft text-warning'
                  : 'border-line bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              Belum dibayar
            </button>

            <select
              value={handoverFilter}
              onChange={(e) => setHandoverFilter(e.target.value as 'ALL' | HandoverType)}
              className="h-9 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink focus:border-accent focus:outline-none"
            >
              <option value="ALL">Semua serah terima</option>
              <option value="ANTAR">Diantar</option>
              <option value="AMBIL">Diambil</option>
            </select>
          </div>
        )}
      </div>

      {/* Tab Content */}
      {tab === 'recap' ? (
        <ProductionRecapTab
          orders={orders}
          canManage={canManage}
          onBulkStarted={(ids) => {
            const set = new Set(ids);
            setOrders((list) =>
              list.map((o) => (set.has(o.id) ? { ...o, fulfillmentStatus: 'DIPRODUKSI' } : o))
            );
          }}
        />
      ) : tab === 'deliveries' ? (
        <DeliveriesTab
          orders={orders}
          canManage={canManage}
          onTransition={(ord, next, allowUnpaid) => void handleTransition(ord, next, allowUnpaid)}
          onOpenSettle={(ord) => setSettleTarget(ord)}
          onOpenDetail={(ord) => setSelectedOrder(ord)}
        />
      ) : loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 w-full animate-pulse rounded-xl bg-subtle" />
          ))}
        </div>
      ) : grouped.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-surface py-12 text-center">
          <ClipboardList className="size-8 text-ink-muted" />
          <p className="mt-2 text-sm font-medium text-ink">Belum ada pesanan</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            Ubah filter atau buat pre-order baru dari halaman Kasir.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map(([dateKey, list]) => (
            <section key={dateKey} className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {formatDateHeading(dateKey)}
              </h2>
              <div className="space-y-2.5">
                {list.map((order) => {
                  const status = order.fulfillmentStatus ?? 'BARU';
                  const primary = canManage
                    ? getPrimaryAction(status, order.handoverType ?? 'ANTAR', order.paymentStatus)
                    : null;
                  const initials = order.customerName
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((s) => s[0]?.toUpperCase())
                    .join('');

                  return (
                    <div
                      key={order.id}
                      onClick={() => setSelectedOrder(order)}
                      className="flex cursor-pointer flex-col gap-3 rounded-xl border border-line bg-surface p-4 transition-colors hover:border-accent/50 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
                          {initials || 'PO'}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-ink">
                              {formatTime(order.scheduledAt)}
                            </span>
                            <span className="font-semibold text-ink">{order.customerName}</span>
                            <Badge tone="neutral">
                              {order.handoverType === 'ANTAR' ? (
                                <span className="inline-flex items-center gap-1">
                                  <Truck className="size-3" /> Antar
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1">
                                  <Store className="size-3" /> Ambil
                                </span>
                              )}
                            </Badge>
                            <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                              <span className={`size-2 rounded-full ${STATUS_DOT[status]}`} />
                              {FULFILLMENT_STATUS_LABELS[status]}
                            </span>
                          </div>
                          {order.handoverType === 'ANTAR' && order.deliveryAddress && (
                            <p className="truncate text-xs text-ink-muted">
                              {order.deliveryAddress}
                            </p>
                          )}
                          <p className="line-clamp-2 text-xs text-ink-muted">{order.itemsSummary}</p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end">
                        <div className="text-right">
                          <Money value={order.totalAmount} className="text-base font-bold text-ink" />
                          <p className="text-[11px] text-ink-muted">
                            {order.paymentStatus === 'PAID' ? 'Lunas' : 'Belum dibayar'}
                          </p>
                        </div>
                        {primary && (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (primary.kind === 'settle') {
                                setSettleTarget(order);
                              } else if (primary.nextStatus) {
                                void handleTransition(order, primary.nextStatus);
                              }
                            }}
                          >
                            {primary.label}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <PreorderDetailSheet
        order={activeOrder}
        canManage={canManage}
        onClose={closeDetail}
        onTransition={(ord, next, allowUnpaid) => void handleTransition(ord, next, allowUnpaid)}
        onOpenSettle={(ord) => setSettleTarget(ord)}
        onPrintNota={(ord) => printReceipt(ord)}
        onCancelled={(orderId) => {
          setOrders((list) => list.filter((o) => o.id !== orderId));
          closeDetail();
        }}
      />

      <PreorderSettleDialog
        order={settleTarget}
        onClose={() => setSettleTarget(null)}
        onSettled={(settled) => {
          setOrders((list) => list.map((o) => (o.id === settled.id ? settled : o)));
          if (selectedOrder?.id === settled.id) setSelectedOrder(settled);
          setSettleTarget(null);
        }}
      />
    </div>
  );
}
