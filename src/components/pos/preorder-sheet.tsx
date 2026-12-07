'use client';

import * as React from 'react';
import { AlertTriangle, MapPin, Plus, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Money } from '@/components/ui/money';
import { MoneyInput } from '@/components/ui/money-input';
import { usePosCart } from './pos-cart-context';
import type { PreorderDraft } from './pos-preorder-state';
import { createClient } from '@/lib/supabase/client';
import { notify } from '@/lib/notify';

const QUICK_TIMES = ['08:00', '10:00', '12:00', '14:00', '16:00'] as const;
const ALL_TIME_SLOTS: string[] = [];
for (let h = 6; h <= 21; h += 1) {
  const hh = String(h).padStart(2, '0');
  ALL_TIME_SLOTS.push(`${hh}:00`, `${hh}:30`);
}

function offsetDateStr(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

function formatScheduleSummary(date: string, time: string): string {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return `${date}, ${time.replace(':', '.')} WIB`;
  const formatted = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `${formatted}, ${time.replace(':', '.')} WIB`;
}

interface PreorderSheetProps {
  open: boolean;
  onClose: () => void;
  draft: PreorderDraft;
  errors: Record<string, string>;
  warnings: string[];
  isSubmitting: boolean;
  onDraftChange: (patch: Partial<PreorderDraft>) => void;
  onCustomerSelected: (customerId: string) => void;
  onSubmit: () => Promise<boolean>;
}

export function PreorderSheet({
  open,
  onClose,
  draft,
  errors,
  warnings,
  isSubmitting,
  onDraftChange,
  onCustomerSelected,
  onSubmit,
}: PreorderSheetProps) {
  const { state, customers, totals, selectCustomer, setNotes } = usePosCart();
  const [custQuery, setCustQuery] = React.useState('');
  const [showQuickAdd, setShowQuickAdd] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newPhone, setNewPhone] = React.useState('');
  const [addingCustomer, setAddingCustomer] = React.useState(false);
  const [showMapInput, setShowMapInput] = React.useState(Boolean(draft.deliveryMapUrl));

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const selectedCustomer = customers.find((c) => c.id === state.customer.selectedCustomerId);
  const filteredCustomers = customers
    .filter((c) => {
      if (!custQuery.trim()) return true;
      const q = custQuery.trim().toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        (c.phoneWhatsApp && c.phoneWhatsApp.toLowerCase().includes(q))
      );
    })
    .slice(0, 6);

  const today = offsetDateStr(0);
  const tomorrow = offsetDateStr(1);
  const dayAfter = offsetDateStr(2);
  const deliveryFee = draft.handoverType === 'ANTAR' ? draft.deliveryFee : 0;
  const grandTotal = totals.grandTotal + deliveryFee;

  const handleQuickAddCustomer = async () => {
    if (!newName.trim() || !newPhone.trim() || addingCustomer) return;
    setAddingCustomer(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('customers')
        .insert({ name: newName.trim(), phone: newPhone.trim() })
        .select('id')
        .single();
      if (error || !data) throw error ?? new Error('Gagal menambah pelanggan.');
      selectCustomer(data.id);
      onCustomerSelected(data.id);
      setShowQuickAdd(false);
      setNewName('');
      setNewPhone('');
      notify.success('Pelanggan baru ditambahkan.');
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Gagal menambah pelanggan.');
    } finally {
      setAddingCustomer(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Detail pesanan"
        className="flex h-full w-full flex-col bg-surface shadow-xl sm:max-w-[520px]"
      >
        {/* Header */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">
          <h2 className="text-base font-semibold text-ink">Detail pesanan</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail pesanan"
            className="flex size-11 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle hover:text-ink"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {warnings.length > 0 && (
            <div className="flex items-start gap-2 rounded-lg bg-warning-soft px-3.5 py-2.5 text-xs text-warning">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <div className="space-y-0.5">
                {warnings.includes('capacity_exceeded') && (
                  <p>Kuota produksi untuk tanggal ini sudah penuh atau hampir penuh.</p>
                )}
                {warnings.includes('lead_time_short') && (
                  <p>Waktu persiapan pesanan kurang dari batas minimum toko.</p>
                )}
              </div>
            </div>
          )}

          {/* a) Pelanggan */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-ink">
              Pelanggan <span className="text-danger">*</span>
            </h3>

            {selectedCustomer ? (
              <div className="flex items-center justify-between rounded-xl border border-line bg-subtle p-3">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
                    {selectedCustomer.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-ink">{selectedCustomer.name}</p>
                      <Badge tone="neutral">{selectedCustomer.loyaltyTier}</Badge>
                    </div>
                    <p className="text-xs text-ink-muted">{selectedCustomer.phoneWhatsApp}</p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => selectCustomer('')}
                >
                  Ganti
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                  <input
                    type="search"
                    aria-required="true"
                    value={custQuery}
                    onChange={(e) => setCustQuery(e.target.value)}
                    placeholder="Cari nama atau nomor WhatsApp..."
                    className="h-11 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-sm text-ink focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="divide-y divide-line rounded-lg border border-line bg-surface">
                  {filteredCustomers.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        selectCustomer(c.id);
                        onCustomerSelected(c.id);
                        setCustQuery('');
                      }}
                      className="flex w-full items-center justify-between px-3 py-2.5 text-left hover:bg-subtle"
                    >
                      <div>
                        <p className="text-sm font-medium text-ink">{c.name}</p>
                        <p className="text-xs text-ink-muted">{c.phoneWhatsApp}</p>
                      </div>
                      <Badge tone="neutral">{c.loyaltyTier}</Badge>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowQuickAdd((v) => !v)}
                    className="flex h-11 w-full items-center gap-2 px-3 text-sm font-medium text-accent hover:bg-subtle"
                  >
                    <Plus className="size-4" />
                    Pelanggan baru
                  </button>
                </div>

                {showQuickAdd && (
                  <div className="space-y-2 rounded-lg border border-line bg-subtle p-3">
                    <input
                      type="text"
                      placeholder="Nama pelanggan"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
                    />
                    <input
                      type="tel"
                      placeholder="Nomor WhatsApp (08...)"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      className="h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
                    />
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={addingCustomer}
                      onClick={() => void handleQuickAddCustomer()}
                    >
                      Simpan pelanggan
                    </Button>
                  </div>
                )}
              </div>
            )}
            {errors.customerId && <p className="text-xs text-danger">{errors.customerId}</p>}
          </section>

          {/* b) Serah terima */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-ink">Serah terima</h3>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-subtle p-1">
              {(['ANTAR', 'AMBIL'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => onDraftChange({ handoverType: type })}
                  className={`h-11 rounded-md text-sm font-medium transition-colors ${
                    draft.handoverType === type
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {type === 'ANTAR' ? 'Diantar' : 'Diambil'}
                </button>
              ))}
            </div>
          </section>

          {/* c) Jadwal */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-ink">
              Jadwal <span className="text-danger">*</span>
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Hari ini', val: today },
                { label: 'Besok', val: tomorrow },
                { label: 'Lusa', val: dayAfter },
              ].map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => onDraftChange({ date: c.val })}
                  className={`h-11 rounded-lg border px-3.5 text-sm font-medium transition-colors ${
                    draft.date === c.val
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-surface text-ink-muted hover:text-ink'
                  }`}
                >
                  {c.label}
                </button>
              ))}
              <input
                type="date"
                min={today}
                aria-required="true"
                value={draft.date}
                onChange={(e) => onDraftChange({ date: e.target.value })}
                className="h-11 rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:border-accent focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_TIMES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onDraftChange({ time: t })}
                  className={`h-11 rounded-lg border px-3 text-sm font-medium tabular-nums transition-colors ${
                    draft.time === t
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-surface text-ink-muted hover:text-ink'
                  }`}
                >
                  {t.replace(':', '.')}
                </button>
              ))}
              <select
                aria-label="Jam lain"
                value={draft.time}
                onChange={(e) => onDraftChange({ time: e.target.value })}
                className="h-11 rounded-lg border border-line bg-surface px-3 text-sm tabular-nums text-ink focus:border-accent focus:outline-none"
              >
                {ALL_TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot.replace(':', '.')}
                  </option>
                ))}
              </select>
            </div>

            <p className="text-xs font-medium text-ink-muted">
              {formatScheduleSummary(draft.date, draft.time)}
            </p>
            {errors.scheduledAt && <p className="text-xs text-danger">{errors.scheduledAt}</p>}
          </section>

          {/* d) Alamat (Diantar only) */}
          {draft.handoverType === 'ANTAR' && (
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-ink">
                Alamat antar <span className="text-danger">*</span>
              </h3>
              <div className="space-y-1.5">
                <textarea
                  rows={2}
                  maxLength={300}
                  aria-required="true"
                  value={draft.deliveryAddress}
                  onChange={(e) => onDraftChange({ deliveryAddress: e.target.value })}
                  placeholder="Alamat lengkap dan patokan"
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink focus:border-accent focus:outline-none"
                />
                <label className="flex items-center gap-2 text-xs text-ink-muted">
                  <input
                    type="checkbox"
                    checked={draft.saveAddress}
                    onChange={(e) => onDraftChange({ saveAddress: e.target.checked })}
                    className="rounded border-line accent-accent"
                  />
                  Simpan sebagai alamat pelanggan
                </label>
                {errors.deliveryAddress && (
                  <p className="text-xs text-danger">{errors.deliveryAddress}</p>
                )}
              </div>

              {!showMapInput ? (
                <button
                  type="button"
                  onClick={() => setShowMapInput(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                >
                  <MapPin className="size-3.5" />
                  Tambah link lokasi
                </button>
              ) : (
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-ink">Link lokasi (opsional)</label>
                  <input
                    type="url"
                    value={draft.deliveryMapUrl}
                    onChange={(e) => onDraftChange({ deliveryMapUrl: e.target.value })}
                    placeholder="https://maps.app.goo.gl/..."
                    className="h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:border-accent focus:outline-none"
                  />
                  <p className="text-xs text-ink-muted">Tempel lokasi dari WhatsApp</p>
                  {errors.deliveryMapUrl && (
                    <p className="text-xs text-danger">{errors.deliveryMapUrl}</p>
                  )}
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-xs font-medium text-ink">Catatan antar (opsional)</label>
                <input
                  type="text"
                  maxLength={200}
                  value={draft.deliveryNote}
                  onChange={(e) => onDraftChange({ deliveryNote: e.target.value })}
                  placeholder="Titip satpam, bel rusak, dll."
                  className="h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:border-accent focus:outline-none"
                />
              </div>
            </section>
          )}

          {/* e) Catatan untuk dapur */}
          <section className="space-y-1.5">
            <label className="block text-sm font-semibold text-ink">
              Catatan untuk dapur (opsional)
            </label>
            <textarea
              rows={2}
              maxLength={200}
              value={state.notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Pisahkan topping, tulis ucapan, dll."
              className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </section>

          {/* f) Ringkasan */}
          <section className="space-y-3 rounded-xl border border-line bg-subtle p-4">
            <h3 className="text-sm font-semibold text-ink">Ringkasan</h3>
            <div className="space-y-1.5 text-sm">
              {state.items.map((it) => (
                <div key={it.product.id} className="flex justify-between gap-2 text-ink">
                  <span>
                    {it.quantity} x {it.product.name}
                  </span>
                  <Money value={it.product.price * it.quantity} />
                </div>
              ))}
            </div>

            {draft.handoverType === 'ANTAR' && (
              <div className="space-y-1.5 border-t border-line pt-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-ink">Ongkos kirim</label>
                  <button
                    type="button"
                    onClick={() => onDraftChange({ deliveryFee: 0 })}
                    className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-medium text-ink-muted hover:text-ink"
                  >
                    Gratis
                  </button>
                </div>
                <MoneyInput
                  aria-label="Ongkos kirim"
                  value={draft.deliveryFee}
                  onChange={(val) => onDraftChange({ deliveryFee: val })}
                />
              </div>
            )}

            <div className="space-y-1 border-t border-line pt-3 text-sm">
              <div className="flex justify-between text-ink-muted">
                <span>Subtotal</span>
                <Money value={totals.subtotal} />
              </div>
              {totals.discountAmount > 0 && (
                <div className="flex justify-between text-success">
                  <span>Diskon</span>
                  <span>-{totals.discountAmountFormatted}</span>
                </div>
              )}
              {totals.taxAmount > 0 && (
                <div className="flex justify-between text-ink-muted">
                  <span>PPN {totals.taxRate}%</span>
                  <span>+{totals.taxAmountFormatted}</span>
                </div>
              )}
              {deliveryFee > 0 && (
                <div className="flex justify-between text-ink-muted">
                  <span>Ongkos kirim</span>
                  <Money value={deliveryFee} />
                </div>
              )}
              <div className="flex justify-between pt-1 font-bold text-ink">
                <span>Total</span>
                <Money value={grandTotal} />
              </div>
              <p className="text-right text-xs text-ink-muted">
                {draft.handoverType === 'ANTAR' ? 'Dibayar saat diantar' : 'Dibayar saat diambil'}
              </p>
            </div>
          </section>
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 border-t border-line bg-surface px-5 py-3.5">
          <div className="mb-2.5 flex items-baseline justify-between">
            <span className="text-xs font-medium text-ink-muted">Total</span>
            <Money value={grandTotal} className="text-2xl font-bold text-ink" />
          </div>
          <Button
            type="button"
            variant="primary"
            isLoading={isSubmitting}
            disabled={state.items.length === 0 || isSubmitting}
            onClick={async () => {
              const ok = await onSubmit();
              if (ok) onClose();
            }}
            className="h-12 w-full"
          >
            Simpan Pesanan
          </Button>
        </div>
      </div>
    </div>
  );
}
