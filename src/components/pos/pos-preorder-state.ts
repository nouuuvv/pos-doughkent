'use client';

import * as React from 'react';
import type { Customer, HandoverType, Order } from '@/types';
import { createPreorderSchema } from '@/lib/validation/preorder';
import { createPreorderRpc } from '@/lib/services/preorder-service';
import { generateIdempotencyKey } from '@/lib/services/checkout-service';
import { notify } from '@/lib/notify';

const PREORDER_DRAFT_KEY = 'pos-preorder-draft';

export interface PreorderDraft {
  handoverType: HandoverType;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  deliveryAddress: string;
  saveAddress: boolean;
  deliveryMapUrl: string;
  deliveryNote: string;
  deliveryFee: number;
}

function getDefaultDate(daysOffset = 1): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export function createInitialPreorderDraft(defaultFee = 0): PreorderDraft {
  return {
    handoverType: 'ANTAR',
    date: getDefaultDate(1),
    time: '10:00',
    deliveryAddress: '',
    saveAddress: true,
    deliveryMapUrl: '',
    deliveryNote: '',
    deliveryFee: defaultFee,
  };
}

function loadPreorderDraft(defaultFee: number): PreorderDraft {
  const fallback = createInitialPreorderDraft(defaultFee);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.sessionStorage.getItem(PREORDER_DRAFT_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PreorderDraft>;
    return {
      ...fallback,
      ...parsed,
      handoverType: parsed.handoverType === 'AMBIL' ? 'AMBIL' : 'ANTAR',
      deliveryFee: typeof parsed.deliveryFee === 'number' ? parsed.deliveryFee : defaultFee,
      saveAddress: parsed.saveAddress !== false,
    };
  } catch {
    return fallback;
  }
}

export function usePosPreorder({
  customers,
  selectedCustomerId,
  defaultDeliveryFee,
  cartItems,
  discountType,
  discountValue,
  taxRate,
  notes,
  onSuccessResetCart,
}: {
  customers: Customer[];
  selectedCustomerId: string;
  defaultDeliveryFee: number;
  cartItems: Array<{ product: { id: string }; quantity: number }>;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  taxRate: number;
  notes: string;
  onSuccessResetCart: () => void;
}) {
  const [draft, setDraft] = React.useState<PreorderDraft>(() =>
    loadPreorderDraft(defaultDeliveryFee)
  );
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [warnings, setWarnings] = React.useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [idempotencyKey, setIdempotencyKey] = React.useState<string>(() =>
    generateIdempotencyKey()
  );
  const [savedOrder, setSavedOrder] = React.useState<Order | null>(null);

  React.useEffect(() => {
    try {
      window.sessionStorage.setItem(PREORDER_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage errors
    }
  }, [draft]);

  const updateDraft = React.useCallback(
    (patch: Partial<PreorderDraft>) => {
      setDraft((prev) => ({ ...prev, ...patch }));
      setErrors({});
      setIdempotencyKey(generateIdempotencyKey());
    },
    []
  );

  // Prefill delivery address when customer changes and address is still empty
  const prefillAddressForCustomer = React.useCallback(
    (customerId: string) => {
      const cust = customers.find((c) => c.id === customerId);
      if (cust?.address) {
        setDraft((prev) =>
          prev.deliveryAddress.trim() ? prev : { ...prev, deliveryAddress: cust.address || '' }
        );
      }
      setErrors({});
    },
    [customers]
  );

  const submitPreorder = React.useCallback(async (): Promise<boolean> => {
    if (isSubmitting || cartItems.length === 0) return false;

    const scheduledAtIso = new Date(`${draft.date}T${draft.time}:00+07:00`).toISOString();
    const parsed = createPreorderSchema.safeParse({
      customer_id: selectedCustomerId,
      handover_type: draft.handoverType,
      scheduled_at: scheduledAtIso,
      delivery_address: draft.handoverType === 'ANTAR' ? draft.deliveryAddress : '',
      delivery_map_url: draft.handoverType === 'ANTAR' ? draft.deliveryMapUrl : '',
      delivery_note: draft.handoverType === 'ANTAR' ? draft.deliveryNote : '',
      delivery_fee: draft.handoverType === 'ANTAR' ? draft.deliveryFee : 0,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      const keyMap: Record<string, string> = {
        customer_id: 'customerId',
        handover_type: 'handoverType',
        scheduled_at: 'scheduledAt',
        delivery_address: 'deliveryAddress',
        delivery_map_url: 'deliveryMapUrl',
        delivery_note: 'deliveryNote',
        delivery_fee: 'deliveryFee',
      };
      for (const issue of parsed.error.issues) {
        const rawKey = String(issue.path[0] ?? 'form');
        const key = keyMap[rawKey] ?? rawKey;
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      notify.error('Periksa kembali detail pre-order.');
      return false;
    }

    setIsSubmitting(true);
    setErrors({});
    try {
      const res = await createPreorderRpc({
        idempotencyKey,
        customerId: parsed.data.customer_id,
        items: cartItems.map((it) => ({ product_id: it.product.id, quantity: it.quantity })),
        handoverType: parsed.data.handover_type,
        scheduledAt: parsed.data.scheduled_at,
        address: parsed.data.delivery_address || null,
        mapUrl: parsed.data.delivery_map_url || null,
        deliveryNote: parsed.data.delivery_note || null,
        deliveryFee: parsed.data.delivery_fee,
        discountType,
        discountValue,
        taxRate,
        notes: notes.trim() || null,
        saveAddress: draft.saveAddress,
      });

      setWarnings(res.warnings);
      setSavedOrder(res.order);
      onSuccessResetCart();
      const fresh = createInitialPreorderDraft(defaultDeliveryFee);
      setDraft(fresh);
      setIdempotencyKey(generateIdempotencyKey());
      try {
        window.sessionStorage.removeItem(PREORDER_DRAFT_KEY);
      } catch {
        // ignore
      }
      notify.success(`Pre-order ${res.order.orderNumber} berhasil disimpan.`);
      return true;
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Gagal menyimpan pre-order.');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, [
    isSubmitting,
    cartItems,
    draft,
    selectedCustomerId,
    notes,
    idempotencyKey,
    discountType,
    discountValue,
    taxRate,
    onSuccessResetCart,
    defaultDeliveryFee,
  ]);

  const startNewPreorder = React.useCallback(() => {
    setSavedOrder(null);
    setWarnings([]);
  }, []);

  return {
    draft,
    errors,
    warnings,
    isSubmitting,
    savedOrder,
    updateDraft,
    prefillAddressForCustomer,
    submitPreorder,
    startNewPreorder,
  };
}
