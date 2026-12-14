'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import { Order } from '@/types';
import { Badge, PaymentStatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Money } from '@/components/ui/money';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { fetchOrders, type TabCounts } from '@/lib/services/orders-service';
import { listVoidRequestsAction } from '@/app/actions/order-void';
import { useCan } from '@/context/user-context';
import { OrderDetailDrawer } from './order-detail-drawer';

type PaymentTabFilter = 'ALL' | 'PAID' | 'UNPAID';

function formatOrderDate(iso?: string) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function summarizeItems(order: Order) {
  if (!order.items.length) return '-';
  const first = `${order.items[0].quantity}x ${order.items[0].productName}`;
  return order.items.length > 1 ? `${first} +${order.items.length - 1} lainnya` : first;
}

function OrdersTableContent() {
  const canViewAllOrders = useCan('orders.view_all');
  const searchParams = useSearchParams();
  const initialPaymentParam = searchParams.get('payment') as PaymentTabFilter | null;
  const deepLinkOrderId = searchParams.get('order');

  const [activeTab, setActiveTab] = React.useState<PaymentTabFilter>(initialPaymentParam || 'ALL');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');
  const [paymentMethod, setPaymentMethod] = React.useState('ALL');
  const [dateFilter, setDateFilter] = React.useState<'ALL' | 'TODAY'>('ALL');
  const [page, setPage] = React.useState(1);

  const [orders, setOrders] = React.useState<Order[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [totalPages, setTotalPages] = React.useState(1);
  const [tabCounts, setTabCounts] = React.useState<TabCounts>({ ALL: 0, PAID: 0, UNPAID: 0 });
  const [reloadTick, setReloadTick] = React.useState(0);

  const [selectedOrderId, setSelectedOrderId] = React.useState<string | null>(deepLinkOrderId);
  const [pendingVoidOrderIds, setPendingVoidOrderIds] = React.useState<Set<string>>(new Set());
  const [prevDeepLink, setPrevDeepLink] = React.useState<string | null>(deepLinkOrderId);
  if (deepLinkOrderId !== prevDeepLink) {
    setPrevDeepLink(deepLinkOrderId);
    if (deepLinkOrderId) setSelectedOrderId(deepLinkOrderId);
  }

  React.useEffect(() => {
    let active = true;
    void listVoidRequestsAction('PENDING').then((list) => {
      if (active) setPendingVoidOrderIds(new Set(list.map((r) => r.orderId)));
    });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  React.useEffect(() => {
    let cancelled = false;
    fetchOrders({
      page,
      pageSize: 10,
      paymentStatus: activeTab,
      paymentMethod,
      searchQuery: debouncedSearch,
      dateFilter,
    })
      .then((res) => {
        if (cancelled) return;
        setOrders(res.orders);
        setTotalPages(res.totalPages);
        setTabCounts(res.counts);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat data transaksi.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, activeTab, paymentMethod, debouncedSearch, dateFilter, reloadTick]);

  const selectedOrder = React.useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId]
  );

  const triggerReload = () => {
    setIsLoading(true);
    setReloadTick((t) => t + 1);
  };

  const tabOptions: readonly { value: PaymentTabFilter; label: string }[] = [
    { value: 'ALL', label: `Semua (${tabCounts.ALL})` },
    { value: 'PAID', label: `Lunas (${tabCounts.PAID})` },
    { value: 'UNPAID', label: `Belum Dibayar (${tabCounts.UNPAID})` },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-ink">
        {canViewAllOrders ? 'Transaksi' : 'Transaksi Saya'}
      </h1>

      <Segmented
        variant="tabs"
        aria-label="Status pembayaran"
        options={tabOptions}
        value={activeTab}
        onChange={(next) => {
          setIsLoading(true);
          setActiveTab(next);
          setPage(1);
        }}
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <Input
            icon={<Search />}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari no. transaksi atau pelanggan"
            aria-label="Cari transaksi"
          />
        </div>
        <div className="sm:w-44">
          <Select
            aria-label="Filter metode pembayaran"
            value={paymentMethod}
            onChange={(e) => {
              setIsLoading(true);
              setPaymentMethod(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">Semua Metode</option>
            <option value="Tunai">Tunai</option>
            <option value="QRIS">QRIS</option>
            <option value="Transfer Bank">Transfer Bank</option>
            <option value="Lainnya">Lainnya</option>
          </Select>
        </div>
        <div className="sm:w-40">
          <Select
            aria-label="Filter tanggal"
            value={dateFilter}
            onChange={(e) => {
              setIsLoading(true);
              setDateFilter(e.target.value as 'ALL' | 'TODAY');
              setPage(1);
            }}
          >
            <option value="ALL">Semua Tanggal</option>
            <option value="TODAY">Hari Ini</option>
          </Select>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-danger/30 bg-danger-soft p-4 text-sm text-danger">
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={triggerReload}>
            Coba lagi
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2 rounded-lg border border-line bg-surface p-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <Skeleton key={n} className="h-10 w-full" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface">
          <EmptyState message="Tidak ada transaksi yang cocok." />
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block">
            <table className="w-full border-collapse text-left">
              <thead className="border-b border-line bg-subtle text-xs font-medium text-ink-muted">
                <tr>
                  <th className="px-4 py-3">No. Transaksi</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Pelanggan</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Metode</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm text-ink">
                {orders.map((order, idx) => (
                  <tr
                    key={order.id}
                    onClick={() => setSelectedOrderId(order.id)}
                    style={idx < 8 ? ({ '--stagger-index': idx } as React.CSSProperties) : undefined}
                    className={`h-[52px] cursor-pointer transition-colors hover:bg-subtle ${
                      idx < 8 ? 'animate-stagger-in' : ''
                    }`}
                  >
                    <td className="px-4 font-mono text-xs font-medium whitespace-nowrap">
                      {order.orderNumber}
                    </td>
                    <td className="px-4 text-xs text-ink-muted whitespace-nowrap">
                      {formatOrderDate(order.createdAt)}
                    </td>
                    <td className="max-w-[160px] truncate px-4 font-medium">
                      {order.customerName || 'Pelanggan Umum'}
                    </td>
                    <td className="max-w-[220px] truncate px-4 text-ink-muted">
                      {summarizeItems(order)}
                    </td>
                    <td className="px-4 text-xs text-ink-muted whitespace-nowrap">
                      {order.paymentMethod || '-'}
                    </td>
                    <td className="px-4 text-right font-medium whitespace-nowrap">
                      <Money value={order.totalAmount} />
                    </td>
                    <td className="px-4 whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <PaymentStatusBadge status={order.paymentStatus} />
                        {pendingVoidOrderIds.has(order.id) && (
                          <Badge tone="warning">Menunggu pembatalan</Badge>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-line rounded-lg border border-line bg-surface md:hidden">
            {orders.map((order) => (
              <button
                key={order.id}
                type="button"
                onClick={() => setSelectedOrderId(order.id)}
                className="flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-subtle cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-ink">
                    {order.customerName || 'Pelanggan Umum'}
                  </span>
                  <Money value={order.totalAmount} className="shrink-0 text-sm font-semibold text-ink" />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                  <span className="truncate">
                    <span className="font-mono">{order.orderNumber}</span> &middot;{' '}
                    {formatOrderDate(order.createdAt)}
                  </span>
                  <PaymentStatusBadge status={order.paymentStatus} />
                </div>
              </button>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-sm text-ink-muted">
              <span className="tabular-nums">
                Halaman {page} dari {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => {
                    setIsLoading(true);
                    setPage((p) => Math.max(1, p - 1));
                  }}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setIsLoading(true);
                    setPage((p) => Math.min(totalPages, p + 1));
                  }}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <OrderDetailDrawer
        order={selectedOrder}
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrderId(null)}
        onRecordPayment={() => triggerReload()}
      />
    </div>
  );
}

export function OrdersTable() {
  return (
    <React.Suspense
      fallback={
        <div className="space-y-2 rounded-lg border border-line bg-surface p-4">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-48 w-full" />
        </div>
      }
    >
      <OrdersTableContent />
    </React.Suspense>
  );
}
