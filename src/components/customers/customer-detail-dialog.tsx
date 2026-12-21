'use client';

import * as React from 'react';
import Link from 'next/link';
import { MessageCircle, Pencil, Phone, ShoppingBag, X } from 'lucide-react';
import { Customer, CustomerFavoriteProduct, Order } from '@/types';
import {
  fetchCustomerFavoriteProducts,
  fetchCustomerOrders,
  updateCustomerNotes,
} from '@/lib/services/customers-service';
import { useCan, useUser } from '@/context/user-context';
import { useStoreSettings } from '@/context/store-settings-context';
import { canAccessHref } from '@/lib/auth/menu';
import { getLoyaltyView } from '@/lib/loyalty';
import { useLoyaltyThresholds } from '@/hooks/use-loyalty-thresholds';
import { formatRelativeDateId } from '@/lib/format/relative-time';
import {
  buildWaLink,
  DEFAULT_WHATSAPP_TEMPLATES,
  renderTemplate,
} from '@/lib/whatsapp/template';
import { formatRupiah } from '@/lib/transaction-calculations';
import { LoyaltyBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Money } from '@/components/ui/money';
import { notify } from '@/lib/notify';

export interface CustomerDetailDialogProps {
  customer: Customer | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit?: (customer: Customer) => void;
  onSelectOrder?: (order: Order) => void;
  onNotesUpdated?: (customerId: string, notes: string | null) => void;
}

function formatMonthYear(iso?: string): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  } catch {
    return '-';
  }
}

export function CustomerDetailDialog({
  customer,
  isOpen,
  onClose,
  onEdit,
  onSelectOrder,
  onNotesUpdated,
}: CustomerDetailDialogProps) {
  const thresholds = useLoyaltyThresholds();

  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);
  const { role, permissions } = useUser();
  const store = useStoreSettings();
  const canManage = useCan('customers.manage');
  const canViewAllOrders = useCan('orders.view_all');
  const canOpenPos = canAccessHref('/pos', role, permissions);
  const canOpenOrders = canAccessHref('/orders', role, permissions);
  const [waMenuOpen, setWaMenuOpen] = React.useState(false);

  const [isDesktopXl, setIsDesktopXl] = React.useState(false);
  const [favorites, setFavorites] = React.useState<CustomerFavoriteProduct[]>([]);
  const [recentOrders, setRecentOrders] = React.useState<Order[]>([]);
  const [notes, setNotes] = React.useState('');
  const [savingNotes, setSavingNotes] = React.useState(false);
  const [prevCustomerId, setPrevCustomerId] = React.useState<string | null>(null);

  if (customer && customer.id !== prevCustomerId) {
    setPrevCustomerId(customer.id);
    setNotes(customer.notes ?? '');
  }

  React.useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const sync = () => setIsDesktopXl(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  React.useEffect(() => {
    if (!isOpen || !isDesktopXl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isDesktopXl, onClose]);

  React.useEffect(() => {
    if (!isOpen || !customer) return;
    let active = true;
    void Promise.all([
      fetchCustomerFavoriteProducts(customer.id).catch(() => []),
      fetchCustomerOrders(customer.id, 1, 5)
        .then((r) => r.orders)
        .catch(() => []),
    ]).then(([favs, orders]) => {
      if (!active) return;
      setFavorites(favs.slice(0, 3));
      setRecentOrders(orders);
    });
    return () => {
      active = false;
    };
  }, [isOpen, customer]);

  if (!customer || !isOpen) return null;

  const initials = customer.name
    .split(' ')
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');

  const hasPhone = Boolean(buildWaLink(customer.phoneWhatsApp));
  const greetTemplates =
    store?.whatsapp_templates?.greet?.length
      ? store.whatsapp_templates.greet
      : DEFAULT_WHATSAPP_TEMPLATES.greet;
  const telHref = customer.phoneWhatsApp && customer.phoneWhatsApp !== '-' ? `tel:${customer.phoneWhatsApp}` : null;
  const progress = getLoyaltyView(customer.loyaltyTier, customer.totalSpend, thresholds);
  const maxFavCount = Math.max(1, ...favorites.map((f) => f.orderCount));

  const openWaTemplate = async (body?: string) => {
    setWaMenuOpen(false);
    if (!body) {
      const link = buildWaLink(customer.phoneWhatsApp);
      if (link) window.open(link, '_blank', 'noopener,noreferrer');
      return;
    }
    let topProduct = favorites[0]?.name ?? null;
    if (!topProduct && body.includes('{produk_favorit}')) {
      const favs = await fetchCustomerFavoriteProducts(customer.id, 1).catch(() => []);
      topProduct = favs[0]?.name ?? null;
    }
    const rendered = renderTemplate(
      body,
      {
        nama: customer.name,
        nama_lengkap: customer.name,
        toko: store?.store_name || 'Puri Donuts',
        terakhir_beli: formatRelativeDateId(customer.lastOrderAt),
        produk_favorit: topProduct,
        level: progress.current,
      },
      'greet'
    );
    const link = buildWaLink(customer.phoneWhatsApp, rendered);
    if (link) window.open(link, '_blank', 'noopener,noreferrer');
  };

  const handleSaveNotes = async () => {
    if (!canManage || savingNotes) return;
    const trimmed = notes.trim();
    if (trimmed === (customer.notes ?? '').trim()) return;
    setSavingNotes(true);
    try {
      await updateCustomerNotes(customer.id, trimmed || null);
      onNotesUpdated?.(customer.id, trimmed || null);
      notify.success('Catatan disimpan');
    } catch {
      notify.error('Gagal menyimpan catatan.');
    } finally {
      setSavingNotes(false);
    }
  };

  const body = (
    <div className="space-y-6">
      {/* Identity */}
      <div className="flex items-start gap-3.5">
        <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-subtle text-lg font-semibold text-ink-muted">
          {initials || '?'}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-lg font-semibold text-ink">{customer.name}</h2>
            <LoyaltyBadge tier={customer.loyaltyTier} size="md" />
          </div>
          <p className="text-sm text-ink-muted tabular-nums">{customer.phoneWhatsApp}</p>
          <p className="text-xs text-ink-faint">
            Pelanggan sejak {formatMonthYear(customer.createdAt)}
          </p>
        </div>
      </div>

      {/* Action row: 3 equal h-10 buttons + Buat pesanan */}
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-2">
          {hasPhone ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setWaMenuOpen((v) => !v)}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-surface text-xs font-medium text-ink transition-colors hover:bg-subtle cursor-pointer"
              >
                <MessageCircle className="size-4 text-success" />
                WhatsApp
              </button>
              {waMenuOpen && (
                <div className="absolute left-0 top-11 z-50 w-56 rounded-lg border border-line bg-surface p-1 shadow-lg">
                  {greetTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => void openWaTemplate(tpl.body)}
                      className="flex w-full items-center rounded-md px-3 py-2 text-left text-xs font-medium text-ink hover:bg-subtle cursor-pointer"
                    >
                      {tpl.name}
                    </button>
                  ))}
                  <div className="my-1 border-t border-line" />
                  <button
                    type="button"
                    onClick={() => void openWaTemplate()}
                    className="flex w-full items-center rounded-md px-3 py-2 text-left text-xs text-ink-muted hover:bg-subtle hover:text-ink cursor-pointer"
                  >
                    Chat kosong
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Button variant="secondary" disabled className="h-10">
              WhatsApp
            </Button>
          )}
          {telHref ? (
            <a
              href={telHref}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface text-xs font-medium text-ink transition-colors hover:bg-subtle"
            >
              <Phone className="size-4 text-ink-muted" />
              Telepon
            </a>
          ) : (
            <Button variant="secondary" disabled className="h-10">
              Telepon
            </Button>
          )}
          <Button
            variant="secondary"
            disabled={!canManage}
            icon={<Pencil className="size-3.5" />}
            className="h-10"
            onClick={() => onEdit?.(customer)}
          >
            Edit
          </Button>
        </div>

        {canOpenPos && (
          <Link
            href={`/pos?customer=${customer.id}`}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-on-accent transition-colors hover:bg-accent-hover"
          >
            <ShoppingBag className="size-4" />
            Buat pesanan
          </Link>
        )}
      </div>

      {/* 2x2 Stats Grid with dividers */}
      <div className="grid grid-cols-2 divide-x divide-y divide-line border-y border-line">
        <div className="py-3 pr-3">
          <p className="text-xs text-ink-muted">Total belanja</p>
          <p className="mt-0.5 text-sm font-semibold text-ink">
            <Money value={customer.totalSpend} />
          </p>
        </div>
        <div className="py-3 pl-3">
          <p className="text-xs text-ink-muted">Transaksi</p>
          <p className="mt-0.5 text-sm font-semibold text-ink tabular-nums">
            {customer.orderCount}
          </p>
        </div>
        <div className="py-3 pr-3">
          <p className="text-xs text-ink-muted">Rata-rata per transaksi</p>
          <p className="mt-0.5 text-sm font-semibold text-ink">
            <Money value={customer.avgOrderValue ?? 0} />
          </p>
        </div>
        <div className="py-3 pl-3">
          <p className="text-xs text-ink-muted">Terakhir beli</p>
          <p className="mt-0.5 text-sm font-semibold text-ink">
            {formatRelativeDateId(customer.lastOrderAt)}
          </p>
        </div>
      </div>

      {/* Loyalty progress */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-ink">{progress.current}</span>
          <span className="text-ink-muted">
            {progress.next
              ? `${formatRupiah(progress.remaining)} lagi menuju ${progress.next}`
              : 'Tier tertinggi'}
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
          <div
            className={`h-full rounded-full transition-all motion-reduce:transition-none ${
              progress.next === 'Silver' ? 'bg-tier-silver-fg' : 'bg-tier-gold-fg'
            }`}
            style={{ width: `${progress.percent}%` }}
          />
        </div>
      </div>

      {/* Produk favorit */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
          Produk favorit
        </h3>
        {favorites.length === 0 ? (
          <p className="text-xs text-ink-muted">Belum ada data produk favorit.</p>
        ) : (
          <ul className="space-y-2.5">
            {favorites.map((fav) => (
              <li key={fav.id} className="flex items-center gap-2.5">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-subtle text-xs font-semibold text-ink-muted">
                  {fav.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-ink">{fav.name}</span>
                    <span className="shrink-0 text-ink-muted tabular-nums">{fav.orderCount}x</span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-subtle">
                    <div
                      className="h-full rounded-full bg-accent/70"
                      style={{ width: `${Math.round((fav.orderCount / maxFavCount) * 100)}%` }}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Catatan */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor="customer-notes" className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Catatan
          </label>
          {canManage && (
            <span className="text-[11px] text-ink-faint tabular-nums">{notes.length}/300</span>
          )}
        </div>
        {canManage ? (
          <textarea
            id="customer-notes"
            rows={3}
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => void handleSaveNotes()}
            placeholder="Contoh: alergi kacang, suka Dark Cokelat"
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
          />
        ) : (
          <p className="text-sm text-ink-muted">{notes || 'Tidak ada catatan.'}</p>
        )}
      </div>

      {/* Riwayat transaksi */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            {canViewAllOrders ? 'Riwayat transaksi' : 'Transaksi Anda'}
          </h3>
          {canOpenOrders && recentOrders.length > 0 && (
            <Link
              href={`/orders?customer=${customer.id}`}
              className="text-xs font-medium text-accent hover:underline"
            >
              Lihat semua transaksi
            </Link>
          )}
        </div>
        {!canViewAllOrders && (
          <p className="text-xs text-ink-muted">
            Total belanja dan level mencakup semua kasir.
          </p>
        )}
        {recentOrders.length === 0 ? (
          <p className="text-xs text-ink-muted">Belum ada transaksi.</p>
        ) : (
          <ul className="divide-y divide-line">
            {recentOrders.map((order) => (
              <li key={order.id}>
                <button
                  type="button"
                  onClick={() => onSelectOrder?.(order)}
                  className="flex w-full items-center justify-between gap-2 py-2 text-left hover:bg-subtle rounded px-1 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ink">{order.itemsSummary}</p>
                    <p className="text-[11px] text-ink-muted">
                      {formatRelativeDateId(order.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs font-medium text-ink">
                      <Money value={order.totalAmount} />
                    </span>
                    <span
                      className={`size-2 rounded-full ${
                        order.paymentStatus === 'PAID' ? 'bg-success' : 'bg-warning'
                      }`}
                    />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );

  if (isDesktopXl) {
    return (
      <aside
        aria-label={`Detail ${customer.name}`}
        className="fixed top-14 md:top-16 right-0 z-40 flex h-[calc(100dvh-3.5rem)] md:h-[calc(100dvh-4rem)] w-[440px] flex-col border-l border-line bg-surface shadow-lg"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-ink">{customer.name}</h2>
            <p className="truncate text-xs text-ink-muted">{customer.phoneWhatsApp || '-'}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel pelanggan"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{body}</div>
      </aside>
    );
  }

  return (
    <Dialog open={isOpen} onClose={onClose} title={customer.name} side="right" size="md">
      {body}
    </Dialog>
  );
}
