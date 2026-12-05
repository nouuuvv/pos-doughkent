'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { formatRupiah, type DiscountType } from '@/lib/transaction-calculations';
import { usePosCart } from './pos-cart-context';
import { POSCustomerSelector } from './pos-customer-selector';

type ActiveDialog = 'customer' | 'discount' | 'tax' | 'notes' | 'pickup' | null;

const DISCOUNT_OPTIONS: readonly { value: DiscountType; label: string }[] = [
  { value: 'PERCENT', label: '% Persen' },
  { value: 'FIXED', label: 'Rp Nominal' },
];

export function POSCartChips() {
  const {
    state,
    totals,
    customerDisplayName,
    setDiscountType,
    setDiscountValue,
    setTaxRate,
    setNotes,
    setPickupSchedule,
  } = usePosCart();

  const [active, setActive] = React.useState<ActiveDialog>(null);
  const { discountType, discountValue, taxRate, notes, pickupSchedule } = state;

  const isDefaultCustomer = customerDisplayName === 'Pelanggan Umum';
  const customerChip = isDefaultCustomer ? 'Pelanggan: Umum' : `Pelanggan: ${customerDisplayName}`;

  const discountChip =
    discountValue > 0
      ? discountType === 'PERCENT'
        ? `Diskon ${discountValue}%`
        : `Diskon ${formatRupiah(discountValue)}`
      : 'Diskon';

  const taxChip = taxRate > 0 ? `PPN ${taxRate}%` : 'PPN';
  const notesChip = notes.trim() ? 'Catatan ✓' : 'Catatan';
  const pickupChip =
    pickupSchedule.trim() && pickupSchedule !== 'Langsung di Tempat'
      ? `Ambil: ${pickupSchedule.trim()}`
      : 'Ambil: Langsung';

  const chipClass = (isSet: boolean) =>
    `inline-flex h-9 items-center rounded-full border px-3 text-xs font-medium transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 motion-reduce:transition-none ${
      isSet
        ? 'border-accent/40 bg-accent-soft text-accent'
        : 'border-line bg-surface text-ink-muted hover:bg-subtle hover:text-ink'
    }`;

  return (
    <>
      <div className="flex flex-wrap gap-2 py-2">
        <button
          type="button"
          onClick={() => setActive('customer')}
          className={chipClass(!isDefaultCustomer)}
        >
          {customerChip}
        </button>
        <button
          type="button"
          onClick={() => setActive('discount')}
          className={chipClass(discountValue > 0)}
        >
          {discountChip}
        </button>
        <button
          type="button"
          onClick={() => setActive('tax')}
          className={chipClass(taxRate > 0)}
        >
          {taxChip}
        </button>
        <button
          type="button"
          onClick={() => setActive('notes')}
          className={chipClass(Boolean(notes.trim()))}
        >
          {notesChip}
        </button>
        <button
          type="button"
          onClick={() => setActive('pickup')}
          className={chipClass(
            Boolean(pickupSchedule.trim()) && pickupSchedule !== 'Langsung di Tempat'
          )}
        >
          {pickupChip}
        </button>
      </div>

      <Dialog
        open={active === 'customer'}
        onClose={() => setActive(null)}
        title="Pelanggan"
        size="sm"
        footer={
          <Button variant="primary" size="md" className="h-11" onClick={() => setActive(null)}>
            Selesai
          </Button>
        }
      >
        <POSCustomerSelector />
      </Dialog>

      <Dialog
        open={active === 'discount'}
        onClose={() => setActive(null)}
        title="Diskon"
        size="sm"
        footer={
          <Button variant="primary" size="md" className="h-11" onClick={() => setActive(null)}>
            Selesai
          </Button>
        }
      >
        <div className="space-y-4">
          <Segmented
            options={DISCOUNT_OPTIONS}
            value={discountType}
            onChange={setDiscountType}
            size="lg"
            aria-label="Jenis diskon"
            className="w-full [&>button]:flex-1"
          />
          <Input
            label={discountType === 'PERCENT' ? 'Persentase (%)' : 'Nominal (Rp)'}
            type="number"
            inputMode="numeric"
            min={0}
            max={discountType === 'PERCENT' ? 100 : totals.subtotal}
            value={discountValue || ''}
            onChange={(e) => setDiscountValue(Math.max(0, Number(e.target.value) || 0))}
            placeholder="0"
            className="h-11"
          />
          {totals.discountAmount > 0 && (
            <p className="text-sm font-medium text-success tabular-nums">
              Potongan: -{totals.discountAmountFormatted}
            </p>
          )}
        </div>
      </Dialog>

      <Dialog
        open={active === 'tax'}
        onClose={() => setActive(null)}
        title="PPN"
        size="sm"
        footer={
          <Button variant="primary" size="md" className="h-11" onClick={() => setActive(null)}>
            Selesai
          </Button>
        }
      >
        <div className="space-y-4">
          <Input
            label="Tarif PPN (%)"
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step={0.5}
            value={taxRate || ''}
            onChange={(e) => setTaxRate(Math.max(0, Number(e.target.value) || 0))}
            placeholder="0"
            className="h-11"
          />
          {totals.taxAmount > 0 && (
            <p className="text-sm text-ink-muted tabular-nums">
              PPN: +{totals.taxAmountFormatted}
            </p>
          )}
        </div>
      </Dialog>

      <Dialog
        open={active === 'notes'}
        onClose={() => setActive(null)}
        title="Catatan Pesanan"
        size="sm"
        footer={
          <Button variant="primary" size="md" className="h-11" onClick={() => setActive(null)}>
            Selesai
          </Button>
        }
      >
        <div className="space-y-2">
          <label htmlFor="pos-order-notes" className="block text-xs font-medium text-ink">
            Catatan
          </label>
          <textarea
            id="pos-order-notes"
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Tambahkan catatan pesanan"
            className="w-full rounded-lg border border-line bg-surface p-3 text-base text-ink placeholder:text-ink-faint outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 md:text-sm"
          />
        </div>
      </Dialog>

      <Dialog
        open={active === 'pickup'}
        onClose={() => setActive(null)}
        title="Jadwal Pengambilan"
        size="sm"
        footer={
          <Button variant="primary" size="md" className="h-11" onClick={() => setActive(null)}>
            Selesai
          </Button>
        }
      >
        <Input
          label="Waktu pengambilan"
          value={pickupSchedule}
          onChange={(e) => setPickupSchedule(e.target.value)}
          placeholder="Langsung di Tempat"
          className="h-11"
        />
      </Dialog>
    </>
  );
}
