'use client';

import * as React from 'react';
import { Plus, Search } from 'lucide-react';
import { Customer, Order } from '@/types';
import { fetchCustomers } from '@/lib/services/customers-service';
import { LoyaltyBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Money } from '@/components/ui/money';
import { OrderDetailDrawer } from '@/components/orders/order-detail-drawer';
import { AddCustomerModal } from './add-customer-modal';
import { CustomerDetailDialog } from './customer-detail-dialog';

export function CustomersView() {
  const [customers, setCustomers] = React.useState<Customer[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [reloadTick, setReloadTick] = React.useState(0);

  const [selectedCustomer, setSelectedCustomer] = React.useState<Customer | null>(null);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingCustomer, setEditingCustomer] = React.useState<Customer | null>(null);
  const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);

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

  const filtered = React.useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phoneWhatsApp?.toLowerCase().includes(q) ?? false) ||
        (c.email?.toLowerCase().includes(q) ?? false)
    );
  }, [customers, searchQuery]);

  const handleSaved = (saved: Customer, mode: 'create' | 'edit') => {
    setCustomers((prev) =>
      mode === 'edit' ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev]
    );
    if (selectedCustomer?.id === saved.id) setSelectedCustomer(saved);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-ink">Pelanggan</h1>
        <Button
          variant="primary"
          icon={<Plus className="size-4" />}
          onClick={() => {
            setEditingCustomer(null);
            setModalOpen(true);
          }}
        >
          Tambah Pelanggan
        </Button>
      </div>

      <Input
        icon={<Search />}
        type="search"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Cari nama, telepon, atau email"
        aria-label="Cari pelanggan"
      />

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
          <EmptyState message="Tidak ada pelanggan yang cocok." />
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block">
            <table className="w-full border-collapse text-left">
              <thead className="border-b border-line bg-subtle text-xs font-medium text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Pelanggan</th>
                  <th className="px-4 py-3">Level</th>
                  <th className="px-4 py-3 text-right">Transaksi</th>
                  <th className="px-4 py-3 text-right">Total Belanja</th>
                  <th className="px-4 py-3 text-right">Terakhir Order</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm text-ink">
                {filtered.map((cust) => {
                  const isSelected = selectedCustomer?.id === cust.id;
                  const phone =
                    cust.phoneWhatsApp && cust.phoneWhatsApp.trim() !== '-'
                      ? cust.phoneWhatsApp.trim()
                      : null;
                  return (
                    <tr
                      key={cust.id}
                      onClick={() => setSelectedCustomer(cust)}
                      className={`h-14 cursor-pointer transition-colors ${
                        isSelected ? 'bg-accent-soft/60' : 'hover:bg-subtle'
                      }`}
                    >
                      <td className="px-4 py-2">
                        <p className="font-medium text-ink">{cust.name}</p>
                        {phone && <p className="text-xs text-ink-muted">{phone}</p>}
                      </td>
                      <td className="px-4">
                        <LoyaltyBadge tier={cust.loyaltyTier} />
                      </td>
                      <td className="px-4 text-right tabular-nums text-ink-muted">
                        {cust.orderCount}
                      </td>
                      <td className="px-4 text-right font-medium">
                        <Money value={cust.totalSpend} />
                      </td>
                      <td className="px-4 text-right text-xs text-ink-muted whitespace-nowrap">
                        {cust.lastOrderDate || '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-line rounded-lg border border-line bg-surface md:hidden">
            {filtered.map((cust) => (
              <button
                key={cust.id}
                type="button"
                onClick={() => setSelectedCustomer(cust)}
                className="flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-subtle cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-ink">{cust.name}</span>
                  <Money value={cust.totalSpend} className="shrink-0 text-sm font-medium text-ink" />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                  <span>
                    {cust.phoneWhatsApp && cust.phoneWhatsApp !== '-' ? cust.phoneWhatsApp : '-'}
                  </span>
                  <LoyaltyBadge tier={cust.loyaltyTier} />
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      <CustomerDetailDialog
        customer={selectedCustomer}
        onClose={() => setSelectedCustomer(null)}
        onEdit={(cust) => {
          setEditingCustomer(cust);
          setModalOpen(true);
        }}
        onSelectOrder={(order) => setSelectedOrder(order)}
      />

      <AddCustomerModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={handleSaved}
        initialCustomer={editingCustomer}
      />

      <OrderDetailDrawer
        order={selectedOrder}
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
      />
    </div>
  );
}
