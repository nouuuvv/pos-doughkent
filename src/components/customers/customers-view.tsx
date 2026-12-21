'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronRight, Download, MessageCircle, Plus, Search } from 'lucide-react';
import { Customer, Order } from '@/types';
import { fetchCustomers } from '@/lib/services/customers-service';
import { useCan } from '@/context/user-context';
import { useStoreSettings } from '@/context/store-settings-context';
import { LoyaltyBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Money } from '@/components/ui/money';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { OrderDetailDrawer } from '@/components/orders/order-detail-drawer';
import { formatRelativeDateId } from '@/lib/format/relative-time';
import { buildCsvWithBom, buildPhoneSearchVariants } from '@/lib/customers/customer-utils';
import {
  buildWaLink,
  DEFAULT_WHATSAPP_TEMPLATES,
  renderTemplate,
} from '@/lib/whatsapp/template';
import { AddCustomerModal } from './add-customer-modal';
import { CustomerDetailDialog } from './customer-detail-dialog';

type TierFilter = 'ALL' | 'Bronze' | 'Silver' | 'Gold';
type SegmentFilter = 'all' | 'new' | 'active' | 'dormant';
type SortKey = 'spend' | 'last_order' | 'newest' | 'name';

const PAGE_SIZE = 50;
const THIRTY_DAYS_MS = 30 * 86_400_000;

export function CustomersView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const canExport = useCan('reports.export');
  const canManage = useCan('customers.manage');
  const store = useStoreSettings();

  const [customers, setCustomers] = React.useState<Customer[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  const [searchQuery, setSearchQuery] = React.useState(() => searchParams.get('q') || '');
  const [tierFilter, setTierFilter] = React.useState<TierFilter>(
    () => (searchParams.get('tier') as TierFilter) || 'ALL'
  );
  const [segmentFilter, setSegmentFilter] = React.useState<SegmentFilter>(
    () => (searchParams.get('filter') as SegmentFilter) || 'all'
  );
  const [sortBy, setSortBy] = React.useState<SortKey>(
    () => (searchParams.get('sort') as SortKey) || 'spend'
  );
  const [visibleCount, setVisibleCount] = React.useState(PAGE_SIZE);

  const [selectedCustomer, setSelectedCustomer] = React.useState<Customer | null>(null);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingCustomer, setEditingCustomer] = React.useState<Customer | null>(null);
  const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);

  React.useEffect(() => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (tierFilter !== 'ALL') params.set('tier', tierFilter);
    if (segmentFilter !== 'all') params.set('filter', segmentFilter);
    if (sortBy !== 'spend') params.set('sort', sortBy);
    const qs = params.toString();
    router.replace(qs ? `/customers?${qs}` : '/customers', { scroll: false });
  }, [searchQuery, tierFilter, segmentFilter, sortBy, router]);

  React.useEffect(() => {
    let cancelled = false;
    fetchCustomers()
      .then((data) => {
        if (cancelled) return;
        setCustomers(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat data pelanggan.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const [nowMs] = React.useState(() => Date.now());

  const stats = React.useMemo(() => {
    let newCount = 0;
    let activeCount = 0;
    let dormantCount = 0;
    const tierCounts = { Bronze: 0, Silver: 0, Gold: 0 };

    for (const c of customers) {
      const upper = String(c.loyaltyTier).toUpperCase();
      if (upper === 'BRONZE') tierCounts.Bronze += 1;
      else if (upper === 'SILVER') tierCounts.Silver += 1;
      else if (upper === 'GOLD') tierCounts.Gold += 1;
      if (c.createdAt && nowMs - new Date(c.createdAt).getTime() <= THIRTY_DAYS_MS) {
        newCount += 1;
      }
      const lastMs = c.lastOrderAt ? new Date(c.lastOrderAt).getTime() : null;
      if (lastMs && nowMs - lastMs <= THIRTY_DAYS_MS) {
        activeCount += 1;
      } else if (c.orderCount > 0) {
        dormantCount += 1;
      }
    }
    return { total: customers.length, newCount, activeCount, dormantCount, tierCounts };
  }, [customers, nowMs]);

  const filtered = React.useMemo(() => {
    const variants = buildPhoneSearchVariants(searchQuery).map((v) => v.toLowerCase());

    const list = customers.filter((c) => {
      if (tierFilter !== 'ALL' && String(c.loyaltyTier).toUpperCase() !== tierFilter.toUpperCase()) {
        return false;
      }
      const lastMs = c.lastOrderAt ? new Date(c.lastOrderAt).getTime() : null;
      if (segmentFilter === 'new') {
        if (!c.createdAt || nowMs - new Date(c.createdAt).getTime() > THIRTY_DAYS_MS) return false;
      } else if (segmentFilter === 'active') {
        if (!lastMs || nowMs - lastMs > THIRTY_DAYS_MS) return false;
      } else if (segmentFilter === 'dormant') {
        if (c.orderCount === 0 || (lastMs && nowMs - lastMs <= THIRTY_DAYS_MS)) return false;
      }

      if (variants.length > 0) {
        const hay = `${c.name} ${c.customerIdCode ?? ''} ${c.phoneWhatsApp ?? ''} ${c.email ?? ''}`.toLowerCase();
        if (!variants.some((v) => hay.includes(v))) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'spend') return b.totalSpend - a.totalSpend;
      if (sortBy === 'last_order') {
        const ta = a.lastOrderAt ? new Date(a.lastOrderAt).getTime() : 0;
        const tb = b.lastOrderAt ? new Date(b.lastOrderAt).getTime() : 0;
        return tb - ta;
      }
      if (sortBy === 'newest') {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      }
      return a.name.localeCompare(b.name, 'id-ID');
    });
  }, [customers, searchQuery, tierFilter, segmentFilter, sortBy, nowMs]);

  const visible = filtered.slice(0, visibleCount);
  const hasFilters = Boolean(searchQuery.trim() || tierFilter !== 'ALL' || segmentFilter !== 'all');

  const handleSaved = (saved: Customer, mode: 'create' | 'edit') => {
    setCustomers((prev) =>
      mode === 'edit' ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev]
    );
    if (selectedCustomer?.id === saved.id) setSelectedCustomer(saved);
  };

  const handleExportCsv = () => {
    const csv = buildCsvWithBom(
      ['nama', 'telepon', 'email', 'level', 'jumlah transaksi', 'total belanja', 'terakhir order', 'catatan'],
      filtered.map((c) => [
        c.name,
        c.phoneWhatsApp === '-' ? '' : c.phoneWhatsApp,
        c.email === '-' ? '' : c.email,
        c.loyaltyTier,
        c.orderCount,
        c.totalSpend,
        c.lastOrderAt ? c.lastOrderDate : '',
        c.notes ?? '',
      ])
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pelanggan-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const storeName = store?.store_name || 'Puri Donuts';
  const defaultGreetBody =
    store?.whatsapp_templates?.greet?.[0]?.body ?? DEFAULT_WHATSAPP_TEMPLATES.greet[0].body;

  const tierOptions: readonly { value: TierFilter; label: string }[] = [
    { value: 'ALL', label: `Semua (${stats.total})` },
    { value: 'Bronze', label: `Bronze (${stats.tierCounts.Bronze})` },
    { value: 'Silver', label: `Silver (${stats.tierCounts.Silver})` },
    { value: 'Gold', label: `Gold (${stats.tierCounts.Gold})` },
  ];

  const stripCells: Array<{ id: SegmentFilter; label: string; value: number }> = [
    { id: 'all', label: 'Total pelanggan', value: stats.total },
    { id: 'new', label: 'Baru (30 hari)', value: stats.newCount },
    { id: 'active', label: 'Aktif', value: stats.activeCount },
    { id: 'dormant', label: 'Perlu disapa', value: stats.dormantCount },
  ];

  return (
    <div
      className={`space-y-4 ${
        selectedCustomer ? 'xl:pr-[456px]' : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h1 className="text-2xl font-semibold text-ink">Pelanggan</h1>
          <span className="text-sm text-ink-muted tabular-nums">{stats.total}</span>
        </div>
        <div className="flex items-center gap-2">
          {canExport && (
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="size-4" />}
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
            >
              Ekspor CSV
            </Button>
          )}
          {canManage && (
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="size-4" />}
              onClick={() => {
                setEditingCustomer(null);
                setModalOpen(true);
              }}
            >
              Tambah Pelanggan
            </Button>
          )}
        </div>
      </div>

      {/* Single bordered 4-cell strip with dividers */}
      <div className="grid grid-cols-2 divide-x divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface md:grid-cols-4 md:divide-y-0">
        {stripCells.map((cell) => {
          const active = segmentFilter === cell.id;
          return (
            <button
              key={cell.id}
              type="button"
              onClick={() => setSegmentFilter(cell.id)}
              className={`px-4 py-3 text-left transition-colors hover:bg-subtle cursor-pointer ${
                active ? 'bg-accent-soft/50' : ''
              }`}
            >
              <p className="text-xs text-ink-muted">{cell.label}</p>
              <p className="mt-0.5 text-lg font-semibold text-ink tabular-nums">{cell.value}</p>
            </button>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex-1">
          <Input
            icon={<Search />}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, kode, atau nomor HP"
            aria-label="Cari pelanggan"
          />
        </div>
        <div className="overflow-x-auto hide-scrollbar">
          <Segmented
            options={tierOptions}
            value={tierFilter}
            onChange={setTierFilter}
            aria-label="Filter level pelanggan"
          />
        </div>
        <div className="w-full lg:w-48">
          <Select
            aria-label="Urutkan pelanggan"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
          >
            <option value="spend">Belanja terbanyak</option>
            <option value="last_order">Terakhir order</option>
            <option value="newest">Terbaru</option>
            <option value="name">Nama A-Z</option>
          </Select>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-danger/30 bg-danger-soft p-4 text-sm text-danger">
          <span>{error}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setIsLoading(true);
              setReloadTick((t) => t + 1);
            }}
          >
            Coba lagi
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2 rounded-lg border border-line bg-surface p-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <Skeleton key={n} className="h-12 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface">
          {hasFilters ? (
            <EmptyState
              message={
                searchQuery.trim()
                  ? `Tidak ada hasil untuk "${searchQuery.trim()}"`
                  : 'Tidak ada pelanggan yang sesuai filter.'
              }
              actionLabel="Hapus filter"
              onAction={() => {
                setSearchQuery('');
                setTierFilter('ALL');
                setSegmentFilter('all');
              }}
            />
          ) : (
            <EmptyState
              message="Belum ada pelanggan terdaftar."
              actionLabel={canManage ? 'Tambah Pelanggan' : undefined}
              onAction={
                canManage
                  ? () => {
                      setEditingCustomer(null);
                      setModalOpen(true);
                    }
                  : undefined
              }
            />
          )}
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-line text-xs font-medium text-ink-muted">
                  <th className="px-4 py-2.5">Pelanggan</th>
                  <th className="px-4 py-2.5">Level</th>
                  <th className="px-4 py-2.5 text-right">Transaksi</th>
                  <th className="px-4 py-2.5 text-right">Total belanja</th>
                  <th className="px-4 py-2.5 text-right">Terakhir order</th>
                  <th className="w-16 px-2 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map((c) => {
                  const initials = c.name
                    .split(' ')
                    .slice(0, 2)
                    .map((w) => w.charAt(0).toUpperCase())
                    .join('');
                  const isSelected = selectedCustomer?.id === c.id;
                  const greetText = renderTemplate(
                    defaultGreetBody,
                    {
                      nama: c.name,
                      nama_lengkap: c.name,
                      toko: storeName,
                      terakhir_beli: formatRelativeDateId(c.lastOrderAt),
                      level: c.loyaltyTier,
                    },
                    'greet'
                  );
                  const greetHref = buildWaLink(c.phoneWhatsApp, greetText);

                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedCustomer(c)}
                      className={`h-14 cursor-pointer transition-colors hover:bg-subtle ${
                        isSelected ? 'bg-accent-soft/40' : ''
                      }`}
                    >
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-3">
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-subtle text-xs font-semibold text-ink-muted">
                            {initials || '?'}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">{c.name}</p>
                            <p className="truncate text-xs text-ink-muted tabular-nums">
                              {c.phoneWhatsApp}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2">
                        <LoyaltyBadge tier={c.loyaltyTier} />
                      </td>
                      <td className="px-4 py-2 text-right text-sm text-ink tabular-nums">
                        {c.orderCount}
                      </td>
                      <td className="px-4 py-2 text-right text-sm font-medium text-ink">
                        <Money value={c.totalSpend} />
                      </td>
                      <td
                        className="px-4 py-2 text-right text-xs text-ink-muted"
                        title={c.lastOrderDate}
                      >
                        {formatRelativeDateId(c.lastOrderAt)}
                      </td>
                      <td className="px-2 py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          {segmentFilter === 'dormant' && greetHref && (
                            <a
                              href={greetHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Sapa ${c.name} via WhatsApp`}
                              title="Sapa via WhatsApp"
                              className="flex size-8 items-center justify-center rounded-lg text-success hover:bg-subtle"
                            >
                              <MessageCircle className="size-4" />
                            </a>
                          )}
                          <ChevronRight className="size-4 text-ink-faint" />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-line rounded-lg border border-line bg-surface md:hidden">
            {visible.map((c) => {
              const initials = c.name
                .split(' ')
                .slice(0, 2)
                .map((w) => w.charAt(0).toUpperCase())
                .join('');
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(c)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-subtle cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-subtle text-xs font-semibold text-ink-muted">
                        {initials || '?'}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <p className="truncate text-sm font-medium text-ink">{c.name}</p>
                        <p className="truncate text-xs text-ink-muted">{c.phoneWhatsApp}</p>
                        <LoyaltyBadge tier={c.loyaltyTier} />
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-medium text-ink">
                        <Money value={c.totalSpend} />
                      </p>
                      <p className="text-xs text-ink-muted">
                        {formatRelativeDateId(c.lastOrderAt)}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          {visible.length < filtered.length && (
            <div className="flex justify-center pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              >
                Muat lebih banyak
              </Button>
            </div>
          )}
        </>
      )}

      <CustomerDetailDialog
        customer={selectedCustomer}
        isOpen={Boolean(selectedCustomer)}
        onClose={() => setSelectedCustomer(null)}
        onEdit={(c) => {
          setEditingCustomer(c);
          setModalOpen(true);
        }}
        onSelectOrder={(o) => setSelectedOrder(o)}
        onNotesUpdated={(id, notes) => {
          setCustomers((prev) => prev.map((c) => (c.id === id ? { ...c, notes } : c)));
          setSelectedCustomer((prev) => (prev && prev.id === id ? { ...prev, notes } : prev));
        }}
      />

      <AddCustomerModal
        isOpen={modalOpen}
        initialCustomer={editingCustomer}
        onClose={() => setModalOpen(false)}
        onSuccess={handleSaved}
      />

      <OrderDetailDrawer
        order={selectedOrder}
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
      />
    </div>
  );
}
