'use client';

import * as React from 'react';
import { MessageCircle, Pencil } from 'lucide-react';
import { Customer, CustomerFavoriteProduct, Order } from '@/types';
import {
  fetchCustomerFavoriteProducts,
  fetchCustomerOrders,
} from '@/lib/services/customers-service';
import { LoyaltyBadge, PaymentStatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState, Skeleton } from '@/components/ui/empty-state';
import { Money } from '@/components/ui/money';

export interface CustomerDetailDialogProps {
  customer: Customer | null;
  onClose: () => void;
  onEdit: (customer: Customer) => void;
  onSelectOrder: (order: Order) => void;
}

function normalizeWhatsAppPhone(phone?: string | null): string | null {
  if (!phone || phone.trim() === '-') return null;
  const digits = phone.replace(/[^0-9]/g, '');
  if (!digits) return null;
  return digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
}

export function CustomerDetailDialog({
  customer,
  onClose,
  onEdit,
  onSelectOrder,
}: CustomerDetailDialogProps) {
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [favorites, setFavorites] = React.useState<CustomerFavoriteProduct[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!customer) return;
    let cancelled = false;
    Promise.all([
      fetchCustomerOrders(customer.id, 1, 5),
      fetchCustomerFavoriteProducts(customer.id, 3),
    ])
      .then(([ordersRes, favs]) => {
        if (cancelled) return;
        setOrders(ordersRes.orders);
        setFavorites(favs.slice(0, 3));
      })
      .catch(() => {
        if (cancelled) return;
        setOrders([]);
        setFavorites([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [customer]);

  if (!customer) return null;

  const phone =
    customer.phoneWhatsApp && customer.phoneWhatsApp.trim() !== '-'
      ? customer.phoneWhatsApp.trim()
      : null;
  const email =
    customer.email && customer.email.trim() !== '-' ? customer.email.trim() : null;
  const waPhone = normalizeWhatsAppPhone(phone);

  return (
    <Dialog
      open={Boolean(customer)}
      onClose={onClose}
      title={customer.name}
      side="right"
      footer={
        <div className="flex w-full gap-2">
          <Button
            variant="secondary"
            icon={<Pencil className="size-4" />}
            onClick={() => onEdit(customer)}
            className="flex-1"
          >
            Edit
          </Button>
          {waPhone && (
            <a
              href={`https://wa.me/${waPhone}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
            >
              <MessageCircle className="size-4" />
              <span>Chat WhatsApp</span>
            </a>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        <div className="space-y-2 border-b border-line pb-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-base font-semibold text-ink">{customer.name}</p>
            <LoyaltyBadge tier={customer.loyaltyTier} />
          </div>
          {phone && <p className="text-sm text-ink-muted">{phone}</p>}
          {email && <p className="text-sm text-ink-muted">{email}</p>}
        </div>

        <div className="grid grid-cols-2 divide-x divide-line rounded-lg border border-line bg-subtle">
          <div className="p-3">
            <p className="text-xs text-ink-muted">Total Belanja</p>
            <Money
              value={customer.totalSpend}
              className="mt-1 block text-base font-semibold text-ink"
            />
          </div>
          <div className="p-3">
            <p className="text-xs text-ink-muted">Transaksi</p>
            <p className="mt-1 text-base font-semibold text-ink tabular-nums">
              {customer.orderCount}
            </p>
          </div>
        </div>

        {favorites.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-ink-muted">Produk Favorit</p>
            <ul className="divide-y divide-line rounded-lg border border-line">
              {favorites.map((fav) => (
                <li
                  key={fav.id}
                  className="flex items-center justify-between px-3 py-2 text-sm"
                >
                  <span className="truncate text-ink">{fav.name}</span>
                  <span className="shrink-0 text-xs text-ink-muted tabular-nums">
                    {fav.orderCount} pcs
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="space-y-2">
          <p className="text-xs font-medium text-ink-muted">Riwayat Transaksi</p>
          {loading ? (
            <Skeleton className="h-24 w-full" />
          ) : orders.length === 0 ? (
            <EmptyState message="Belum ada riwayat transaksi." />
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {orders.map((order) => (
                <li key={order.id}>
                  <button
                    type="button"
                    onClick={() => onSelectOrder(order)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-subtle cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-medium text-ink">
                        {order.orderNumber}
                      </p>
                      <p className="text-xs text-ink-muted">{order.paymentMethod || '-'}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Money value={order.totalAmount} className="text-sm font-medium text-ink" />
                      <PaymentStatusBadge status={order.paymentStatus} />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Dialog>
  );
}
