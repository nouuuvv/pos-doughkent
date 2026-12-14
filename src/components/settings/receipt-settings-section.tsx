'use client';

import * as React from 'react';
import { useSaveMorph } from './use-morph-status';
import { useState } from 'react';
import { Save } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { updateReceiptConfigAction } from '@/app/actions/settings';
import { notify } from '@/lib/notify';
import type { ReceiptConfigFieldErrors } from '@/lib/services/settings-validator';
import type { Order } from '@/types';
import type { PaperSize, ReceiptConfig, StoreSettings } from '@/types/settings';
import { Receipt } from '@/components/receipt/receipt';
import { usePrintReceipt } from '@/components/receipt/print-receipt';

const SAMPLE_ORDER: Order = {
  id: 'sample-order',
  orderNumber: 'INV-2026-001',
  customerName: 'Tamu',
  cashierName: 'Staf Kasir',
  itemsSummary: '2x Donat Cokelat, 1x Kopi Susu',
  items: [
    { id: '1', productId: 'p1', productName: 'Donat Cokelat', quantity: 2, unitPrice: 12000, totalPrice: 24000 },
    { id: '2', productId: 'p2', productName: 'Kopi Susu', quantity: 1, unitPrice: 18000, totalPrice: 18000 },
  ],
  subtotal: 42000,
  totalAmount: 42000,
  totalAmountFormatted: 'Rp 42.000',
  paymentMethod: 'Tunai',
  paymentStatus: 'PAID',
  productionStatus: 'COMPLETED',
  cashReceived: 50000,
  changeAmount: 8000,
  createdAt: '2026-12-04T10:30:00.000Z',
};

interface ReceiptSettingsSectionProps {
  settings: StoreSettings;
  canEdit: boolean;
  userRoleLabel: string;
  onUpdated: (updated: StoreSettings) => void;
}

export function ReceiptSettingsSection({
  settings,
  canEdit,
  userRoleLabel,
  onUpdated,
}: ReceiptSettingsSectionProps) {
  const [config, setConfig] = useState<ReceiptConfig>(settings.receipt_config);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const saveMorph = useSaveMorph(isSubmitting);
  const [fieldErrors, setFieldErrors] = useState<ReceiptConfigFieldErrors>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const handleToggle = (
    key:
      | 'show_logo'
      | 'show_address'
      | 'show_phone'
      | 'show_cashier_name'
      | 'show_customer_name'
  ) => {
    if (!canEdit || isSubmitting) return;
    setConfig((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canEdit || isSubmitting) return;

    setIsSubmitting(true);
    setFeedback(null);
    setFieldErrors({});

    try {
      const result = await updateReceiptConfigAction(config);
      if (!result.success || !result.data) {
        setFieldErrors(result.fieldErrors ?? {});
        notify.error(result.error || 'Gagal menyimpan konfigurasi struk.');
        return;
      }

      setConfig(result.data.receipt_config);
      onUpdated(result.data);
      notify.success('Pengaturan struk disimpan.');
    } catch {
      notify.error('Terjadi gangguan jaringan saat menyimpan konfigurasi struk.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const { printReceipt } = usePrintReceipt();
  const previewStore: StoreSettings = { ...settings, receipt_config: config };

  const handleTestPrint = () => {
    printReceipt(SAMPLE_ORDER, previewStore);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Kolom Pengaturan */}
      <Card className="xl:col-span-7">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <CardTitle>Printer &amp; Struk</CardTitle>
              <Badge>
                {canEdit ? userRoleLabel : `${userRoleLabel} • Hanya Lihat`}
              </Badge>
            </div>
            <p className="text-xs text-ink-muted">
              Sesuaikan ukuran kertas thermal, elemen informasi, dan pesan penutup pada struk.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            
            onClick={handleTestPrint}
          >
            Test Print
          </Button>
        </CardHeader>

        <CardContent className="p-4 md:p-6">
          {feedback && (
            <div
              role="status"
              className={`mb-5 rounded-lg border px-4 py-3 text-sm flex items-start gap-2.5 ${
                feedback.type === 'success'
                  ? 'bg-subtle border-line text-ink'
                  : 'bg-danger-soft/40 border-error/30 text-on-error-container'
              }`}
            >
              
              <span>{feedback.message}</span>
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-5">
            {/* Ukuran Kertas */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-ink-muted">
                Ukuran Kertas Thermal
              </label>
              <div className="grid grid-cols-2 gap-3">
                {(['58mm', '80mm'] as PaperSize[]).map((size) => {
                  const active = config.paper_size === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      disabled={!canEdit || isSubmitting}
                      onClick={() => setConfig((prev) => ({ ...prev, paper_size: size }))}
                      className={`px-4 py-2.5 rounded-lg border text-sm font-medium transition-all text-left flex items-center justify-between ${
                        active
                          ? 'border-accent bg-subtle text-ink'
                          : 'border-line bg-surface text-ink-muted hover:bg-subtle/50'
                      } disabled:opacity-60`}
                    >
                      <span>Thermal {size}</span>
                    </button>
                  );
                })}
              </div>
              {fieldErrors.paper_size && (
                <p className="text-xs text-danger font-medium">{fieldErrors.paper_size}</p>
              )}
            </div>

            {/* Elemen yang Ditampilkan */}
            <div className="space-y-2.5">
              <span className="block text-xs font-medium text-ink-muted">
                Elemen Informasi pada Struk
              </span>
              <div className="divide-y divide-line/30 border border-line/60 rounded-lg">
                {[
                  { key: 'show_logo', label: 'Tampilkan Logo Toko' },
                  { key: 'show_address', label: 'Tampilkan Alamat Toko' },
                  { key: 'show_phone', label: 'Tampilkan Nomor Telepon / WhatsApp' },
                  { key: 'show_cashier_name', label: 'Tampilkan Nama Kasir' },
                  { key: 'show_customer_name', label: 'Tampilkan Nama Pelanggan' },
                ].map((item) => {
                  const key = item.key as
                    | 'show_logo'
                    | 'show_address'
                    | 'show_phone'
                    | 'show_cashier_name'
                    | 'show_customer_name';
                  const checked = Boolean(config[key]);
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between px-3.5 py-2.5 text-sm text-ink"
                    >
                      <span>{item.label}</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        aria-label={item.label}
                        disabled={!canEdit || isSubmitting}
                        onClick={() => handleToggle(key)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 cursor-pointer ${
                          checked ? 'bg-accent' : 'bg-line'
                        }`}
                      >
                        <span
                          className={`inline-block size-4 transform rounded-full bg-white transition-transform ${
                            checked ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Footer Message & Note */}
            <div className="space-y-1.5">
              <label
                htmlFor="footer_message"
                className="block text-xs font-medium text-ink-muted"
              >
                Pesan Penutup Struk
              </label>
              <textarea
                id="footer_message"
                rows={2}
                value={config.footer_message}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, footer_message: e.target.value }))
                }
                disabled={!canEdit || isSubmitting}
                className="w-full px-3.5 py-2 bg-surface border border-line rounded-lg text-sm text-ink focus:border-accent focus:ring-1 focus:ring-primary outline-none transition-all  disabled:opacity-60"
              />
              {fieldErrors.footer_message && (
                <p className="text-xs text-danger font-medium">{fieldErrors.footer_message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="footer_note"
                className="block text-xs font-medium text-ink-muted"
              >
                Catatan kaki
              </label>
              <Input
                id="footer_note"
                value={config.footer_note}
                onChange={(e) => setConfig((prev) => ({ ...prev, footer_note: e.target.value }))}
                error={fieldErrors.footer_note}
                disabled={!canEdit || isSubmitting}
              />
            </div>

            {canEdit && (
              <div className="flex justify-end pt-2 border-t border-line/30">
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  icon={<Save className="size-4" />}
                  isLoading={isSubmitting}
                  disabled={isSubmitting}
                  className="min-w-[180px]"
                >
                  {saveMorph === 'loading'
                    ? 'Menyimpan...'
                    : saveMorph === 'success'
                      ? 'Tersimpan'
                      : saveMorph === 'error'
                        ? 'Gagal Menyimpan'
                        : 'Simpan Konfigurasi Struk'}
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Kolom Live Preview Struk */}
      <Card className="xl:col-span-5 bg-subtle">
        <CardHeader>
          <CardTitle>Preview Struk ({config.paper_size})</CardTitle>
        </CardHeader>
        <CardContent className="p-4 md:p-6 flex justify-center overflow-x-auto">
          <div className="rounded-lg border border-line bg-white">
            <Receipt order={SAMPLE_ORDER} store={previewStore} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
