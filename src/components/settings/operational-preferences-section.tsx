'use client';

import * as React from 'react';
import { useSaveMorph } from './use-morph-status';
import { useState } from 'react';
import { Save } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { updateOperationalPreferencesAction } from '@/app/actions/settings';
import type { OperationalPreferencesFieldErrors } from '@/lib/services/settings-validator';
import type { StoreSettings } from '@/types/settings';

interface OperationalPreferencesSectionProps {
  settings: StoreSettings;
  canEdit: boolean;
  userRoleLabel: string;
  onUpdated: (updated: StoreSettings) => void;
}

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Jakarta', label: 'WIB — Asia/Jakarta (UTC+7)' },
  { value: 'Asia/Makassar', label: 'WITA — Asia/Makassar (UTC+8)' },
  { value: 'Asia/Jayapura', label: 'WIT — Asia/Jayapura (UTC+9)' },
  { value: 'UTC', label: 'UTC (UTC+0)' },
];

export function OperationalPreferencesSection({
  settings,
  canEdit,
  userRoleLabel,
  onUpdated,
}: OperationalPreferencesSectionProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const saveMorph = useSaveMorph(isSubmitting);
  const [taxRate, setTaxRate] = useState<string>(String(settings.default_tax_rate));
  const [currencySymbol, setCurrencySymbol] = useState<string>(settings.currency_symbol);
  const [timezone, setTimezone] = useState<string>(settings.timezone);
  const [fieldErrors, setFieldErrors] = useState<OperationalPreferencesFieldErrors>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const handleStartEdit = () => {
    if (!canEdit) return;
    setTaxRate(String(settings.default_tax_rate));
    setCurrencySymbol(settings.currency_symbol);
    setTimezone(settings.timezone);
    setFieldErrors({});
    setFeedback(null);
    setIsEditing(true);
  };

  const handleCancel = () => {
    setTaxRate(String(settings.default_tax_rate));
    setCurrencySymbol(settings.currency_symbol);
    setTimezone(settings.timezone);
    setFieldErrors({});
    setFeedback(null);
    setIsEditing(false);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canEdit || isSubmitting) return;

    setIsSubmitting(true);
    setFeedback(null);
    setFieldErrors({});

    try {
      const result = await updateOperationalPreferencesAction({
        default_tax_rate: Number(taxRate),
        currency_symbol: currencySymbol,
        timezone,
      });

      if (!result.success || !result.data) {
        setFieldErrors(result.fieldErrors ?? {});
        setFeedback({
          type: 'error',
          message: result.error || 'Gagal menyimpan preferensi operasional.',
        });
        return;
      }

      onUpdated(result.data);
      setIsEditing(false);
      setFeedback({
        type: 'success',
        message: 'Preferensi operasional berhasil diperbarui.',
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'Terjadi gangguan jaringan saat menyimpan preferensi operasional.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const tzLabel =
    TIMEZONE_OPTIONS.find((opt) => opt.value === settings.timezone)?.label || settings.timezone;

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <CardTitle>Preferensi Operasional</CardTitle>
            <Badge>
              {canEdit ? userRoleLabel : `${userRoleLabel} • Hanya Lihat`}
            </Badge>
          </div>
          <p className="text-xs text-ink-muted">
            Pengaturan tarif pajak default, simbol mata uang, dan zona waktu operasional toko.
          </p>
        </div>

        {canEdit && !isEditing && (
          <Button type="button" variant="secondary" size="sm"  onClick={handleStartEdit}>
            Ubah Preferensi
          </Button>
        )}
      </CardHeader>

      <CardContent className="p-4 md:p-6 space-y-5">
        {feedback && (
          <div
            role="status"
            className={`rounded-lg border px-4 py-3 text-sm flex items-start gap-2.5 ${
              feedback.type === 'success'
                ? 'bg-subtle border-line text-ink'
                : 'bg-danger-soft/40 border-error/30 text-on-error-container'
            }`}
          >
            
            <span>{feedback.message}</span>
          </div>
        )}

        {isEditing ? (
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="default_tax_rate"
                  className="block text-xs font-medium text-ink-muted"
                >
                  Tarif Pajak Default (%)
                </label>
                <Input
                  id="default_tax_rate"
                  type="number"
                  step="0.01"
                  min={0}
                  max={100}
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  error={fieldErrors.default_tax_rate}
                  disabled={isSubmitting}
                />
                <p className="text-xs text-ink-muted">
                  Hanya berlaku untuk transaksi baru. Tidak mengubah transaksi historis.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="currency_symbol"
                  className="block text-xs font-medium text-ink-muted"
                >
                  Simbol Mata Uang
                </label>
                <Input
                  id="currency_symbol"
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                  placeholder="Rp"
                  error={fieldErrors.currency_symbol}
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <label
                  htmlFor="timezone"
                  className="block text-xs font-medium text-ink-muted"
                >
                  Zona Waktu Operasional
                </label>
                <select
                  id="timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full px-3.5 py-2 bg-surface border border-line rounded-lg text-sm text-ink focus:border-accent focus:ring-1 focus:ring-primary outline-none transition-all "
                >
                  {TIMEZONE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {fieldErrors.timezone && (
                  <p className="mt-1 text-xs text-danger font-medium">{fieldErrors.timezone}</p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-line/30">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleCancel}
                disabled={isSubmitting}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                icon={<Save className="size-4" />}
                isLoading={isSubmitting}
                disabled={isSubmitting}
                className="min-w-[148px]"
              >
                {saveMorph === 'loading'
                  ? 'Menyimpan...'
                  : saveMorph === 'success'
                    ? 'Tersimpan'
                    : saveMorph === 'error'
                      ? 'Gagal Menyimpan'
                      : 'Simpan Preferensi'}
              </Button>
            </div>
          </form>
        ) : (
          <dl className="grid grid-cols-1 md:grid-cols-3 gap-5 text-sm">
            <div className="space-y-1">
              <dt className="text-xs font-medium text-ink-muted">Tarif Pajak Default</dt>
              <dd className="text-ink font-semibold">{settings.default_tax_rate}%</dd>
            </div>

            <div className="space-y-1">
              <dt className="text-xs font-medium text-ink-muted">Simbol Mata Uang</dt>
              <dd className="text-ink font-semibold">{settings.currency_symbol}</dd>
            </div>

            <div className="space-y-1">
              <dt className="text-xs font-medium text-ink-muted">Zona Waktu</dt>
              <dd className="text-ink font-semibold">{tzLabel}</dd>
            </div>
          </dl>
        )}
      </CardContent>
    </Card>
  );
}
