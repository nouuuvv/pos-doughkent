'use client';

import * as React from 'react';
import { useSaveMorph } from './use-morph-status';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ImageUpload, deleteStorageObjectByUrl } from '@/components/ui/image-upload';
import { Input } from '@/components/ui/input';
import { IMAGE_UPLOAD_PRESETS } from '@/lib/utils/image-upload';
import { updatePaymentConfigAction } from '@/app/actions/payment-config';
import { handleActionResult } from '@/lib/action-result';
import type { PaymentConfig, TransferBankAccount } from '@/types/settings';

const DEFAULT_PAYMENT_CONFIG: PaymentConfig = {
  methods: {
    TUNAI: { enabled: true },
    QRIS: { enabled: true, qris_image_url: null, merchant_name: null },
    TRANSFER: { enabled: true, accounts: [] },
    LAINNYA: { enabled: true },
  },
};

interface PaymentMethodsSectionProps {
  initialConfig?: PaymentConfig | null;
  canEdit?: boolean;
  onUpdated?: (next: PaymentConfig) => void;
}

export function PaymentMethodsSection({
  initialConfig,
  canEdit = false,
  onUpdated,
}: PaymentMethodsSectionProps) {
  const base = initialConfig ?? DEFAULT_PAYMENT_CONFIG;
  const [saved, setSaved] = React.useState<PaymentConfig>(base);
  const [draft, setDraft] = React.useState<PaymentConfig>(base);
  const [saving, setSaving] = React.useState(false);
  const saveMorph = useSaveMorph(saving);
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const { methods } = draft;

  const enabledCount = Object.values(methods).filter((m) => m.enabled).length;

  const toggleMethod = (key: keyof PaymentConfig['methods']) => {
    if (!canEdit) return;
    if (methods[key].enabled && enabledCount <= 1) {
      setFeedback({ type: 'err', text: 'Minimal satu metode pembayaran harus aktif.' });
      return;
    }
    setFeedback(null);
    setDraft((prev) => ({
      methods: {
        ...prev.methods,
        [key]: { ...prev.methods[key], enabled: !prev.methods[key].enabled },
      },
    }));
  };

  const updateAccount = (index: number, patch: Partial<TransferBankAccount>) => {
    setDraft((prev) => {
      const next = prev.methods.TRANSFER.accounts.map((acc, i) =>
        i === index ? { ...acc, ...patch } : acc
      );
      return {
        methods: {
          ...prev.methods,
          TRANSFER: { ...prev.methods.TRANSFER, accounts: next },
        },
      };
    });
  };

  const addAccount = () => {
    if (methods.TRANSFER.accounts.length >= 3) return;
    setDraft((prev) => ({
      methods: {
        ...prev.methods,
        TRANSFER: {
          ...prev.methods.TRANSFER,
          accounts: [
            ...prev.methods.TRANSFER.accounts,
            { bank_name: '', account_number: '', account_holder: '' },
          ],
        },
      },
    }));
  };

  const removeAccount = (index: number) => {
    setDraft((prev) => ({
      methods: {
        ...prev.methods,
        TRANSFER: {
          ...prev.methods.TRANSFER,
          accounts: prev.methods.TRANSFER.accounts.filter((_, i) => i !== index),
        },
      },
    }));
  };

  const handleSave = async () => {
    if (!canEdit || !isDirty) return;
    setSaving(true);
    setFeedback(null);
    const previousQris = saved.methods.QRIS.qris_image_url;
    try {
      const res = await updatePaymentConfigAction(draft);
      if (!handleActionResult(res, { success: 'Pengaturan pembayaran disimpan.' }) || !res.data) {
        return;
      }
      if (previousQris && previousQris !== res.data.methods.QRIS.qris_image_url) {
        void deleteStorageObjectByUrl(previousQris, IMAGE_UPLOAD_PRESETS.qris.bucket);
      }
      setSaved(res.data);
      setDraft(res.data);
      onUpdated?.(res.data);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <Card>
        <CardHeader>
          <CardTitle>Metode Pembayaran</CardTitle>
          {!canEdit && <span className="text-xs text-ink-muted">Hanya owner yang dapat mengubah</span>}
        </CardHeader>
        <CardContent className="space-y-6">
          {feedback && (
            <p
              role="status"
              className={`rounded-lg border p-3 text-xs font-medium ${
                feedback.type === 'ok'
                  ? 'border-success/30 bg-success-soft text-success'
                  : 'border-danger/30 bg-danger-soft text-danger'
              }`}
            >
              {feedback.text}
            </p>
          )}

          {(
            [
              { key: 'TUNAI' as const, label: 'Tunai' },
              { key: 'QRIS' as const, label: 'QRIS' },
              { key: 'TRANSFER' as const, label: 'Transfer Bank' },
              { key: 'LAINNYA' as const, label: 'Lainnya' },
            ] as const
          ).map((item) => {
            const enabled = methods[item.key].enabled;
            return (
              <div key={item.key} className="space-y-4 border-b border-line pb-5 last:border-b-0 last:pb-0">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-ink">{item.label}</p>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={`Aktifkan ${item.label}`}
                    disabled={!canEdit || saving}
                    onClick={() => toggleMethod(item.key)}
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                      enabled ? 'bg-accent' : 'bg-line'
                    }`}
                  >
                    <span
                      className={`inline-block size-4 rounded-full bg-white transition-transform ${
                        enabled ? 'translate-x-4' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                {item.key === 'QRIS' && enabled && (
                  <div className="space-y-3 pl-1">
                    <ImageUpload
                      value={methods.QRIS.qris_image_url}
                      onChange={(url) =>
                        setDraft((prev) => ({
                          methods: {
                            ...prev.methods,
                            QRIS: { ...prev.methods.QRIS, qris_image_url: url },
                          },
                        }))
                      }
                      bucket={IMAGE_UPLOAD_PRESETS.qris.bucket}
                      pathPrefix={IMAGE_UPLOAD_PRESETS.qris.pathPrefix}
                      maxSidePx={IMAGE_UPLOAD_PRESETS.qris.maxSidePx}
                      quality={IMAGE_UPLOAD_PRESETS.qris.quality}
                      shape="square"
                      label="Gambar QRIS Toko"
                      disabled={!canEdit || saving}
                    />
                    <Input
                      label="Nama Merchant QRIS"
                      value={methods.QRIS.merchant_name ?? ''}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          methods: {
                            ...prev.methods,
                            QRIS: { ...prev.methods.QRIS, merchant_name: e.target.value || null },
                          },
                        }))
                      }
                      disabled={!canEdit || saving}
                    />
                  </div>
                )}

                {item.key === 'TRANSFER' && enabled && (
                  <div className="space-y-3 pl-1">
                    {methods.TRANSFER.accounts.map((acc, idx) => (
                      <div key={idx} className="grid grid-cols-1 gap-2 rounded-lg border border-line bg-subtle p-3 sm:grid-cols-3">
                        <Input
                          label="Bank"
                          value={acc.bank_name}
                          onChange={(e) => updateAccount(idx, { bank_name: e.target.value })}
                          placeholder="BCA"
                          disabled={!canEdit || saving}
                        />
                        <Input
                          label="No. Rekening"
                          value={acc.account_number}
                          onChange={(e) => updateAccount(idx, { account_number: e.target.value })}
                          disabled={!canEdit || saving}
                        />
                        <div className="flex items-end gap-2">
                          <div className="flex-1">
                            <Input
                              label="Atas Nama"
                              value={acc.account_holder}
                              onChange={(e) => updateAccount(idx, { account_holder: e.target.value })}
                              disabled={!canEdit || saving}
                            />
                          </div>
                          {canEdit && (
                            <Button
                              variant="ghost"
                              size="sm"
                              icon={<Trash2 className="size-4" />}
                              aria-label="Hapus rekening"
                              onClick={() => removeAccount(idx)}
                            />
                          )}
                        </div>
                      </div>
                    ))}
                    {canEdit && methods.TRANSFER.accounts.length < 3 && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<Plus className="size-4" />}
                        onClick={addAccount}
                      >
                        Tambah Rekening
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {canEdit && isDirty && (
        <div className="sticky bottom-4 z-20 flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-lg">
          <p className="text-sm text-ink-muted">Perubahan metode pembayaran belum disimpan</p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={saving} onClick={() => setDraft(saved)}>
              Batal
            </Button>
            <Button variant="primary" size="sm" isLoading={saving} onClick={handleSave} className="min-w-[96px]">
              {saveMorph === 'loading'
                ? 'Menyimpan...'
                : saveMorph === 'success'
                  ? 'Tersimpan'
                  : saveMorph === 'error'
                    ? 'Gagal'
                    : 'Simpan'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
