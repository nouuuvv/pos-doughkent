'use client';

import * as React from 'react';
import { Edit2, Save } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { LoyaltyBadge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { notify } from '@/lib/notify';
import { formatRupiah } from '@/lib/transaction-calculations';
import {
  previewLoyaltyThresholdImpactAction,
  updateLoyaltyThresholdsAction,
} from '@/app/actions/settings';
import type { LoyaltyThresholdsFieldErrors } from '@/lib/services/settings-validator';
import type { StoreSettings } from '@/types/settings';
import { useSaveMorph } from './use-morph-status';

interface LoyaltyProgramCardProps {
  settings: StoreSettings;
  canEdit: boolean;
  onUpdated: (updated: StoreSettings) => void;
}

export function LoyaltyProgramCard({
  settings,
  canEdit,
  onUpdated,
}: LoyaltyProgramCardProps) {
  const [isEditing, setIsEditing] = React.useState(false);
  const [silverValue, setSilverValue] = React.useState<number>(settings.loyalty_silver_min);
  const [goldValue, setGoldValue] = React.useState<number>(settings.loyalty_gold_min);
  const [fieldErrors, setFieldErrors] = React.useState<LoyaltyThresholdsFieldErrors>({});
  const [isPreviewing, setIsPreviewing] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [impact, setImpact] = React.useState<{
    movedUp: number;
    movedDown: number;
    unchanged: number;
    total: number;
  } | null>(null);

  const saveMorph = useSaveMorph(isSaving);

  const isDirty =
    silverValue !== settings.loyalty_silver_min || goldValue !== settings.loyalty_gold_min;

  const handleStartEdit = () => {
    if (!canEdit) return;
    setSilverValue(settings.loyalty_silver_min);
    setGoldValue(settings.loyalty_gold_min);
    setFieldErrors({});
    setIsEditing(true);
  };

  const handleCancel = () => {
    setSilverValue(settings.loyalty_silver_min);
    setGoldValue(settings.loyalty_gold_min);
    setFieldErrors({});
    setIsEditing(false);
  };

  const validateClient = (): boolean => {
    const errors: LoyaltyThresholdsFieldErrors = {};
    if (!Number.isInteger(silverValue) || silverValue <= 0) {
      errors.loyalty_silver_min = 'Batas Silver harus lebih dari Rp 0.';
    }
    if (!Number.isInteger(goldValue) || goldValue <= 0) {
      errors.loyalty_gold_min = 'Batas Gold harus lebih dari Rp 0.';
    }
    if (!errors.loyalty_silver_min && !errors.loyalty_gold_min && goldValue <= silverValue) {
      errors.loyalty_gold_min = 'Batas Gold harus lebih besar dari batas Silver.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleOpenConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !isDirty || isPreviewing || isSaving) return;
    if (!validateClient()) return;

    setIsPreviewing(true);
    try {
      const res = await previewLoyaltyThresholdImpactAction({
        loyalty_silver_min: silverValue,
        loyalty_gold_min: goldValue,
      });
      if (!res.success || !res.data) {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        notify.error(res.error || 'Gagal menghitung dampak perubahan tier.');
        return;
      }
      setImpact(res.data);
      setConfirmOpen(true);
    } catch {
      notify.error('Terjadi gangguan jaringan saat menghitung dampak tier.');
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!canEdit || isSaving) return;
    setIsSaving(true);
    try {
      const res = await updateLoyaltyThresholdsAction({
        loyalty_silver_min: silverValue,
        loyalty_gold_min: goldValue,
      });
      if (!res.success || !res.data) {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        notify.error(res.error || 'Gagal menyimpan batas tier loyalitas.');
        return;
      }
      setConfirmOpen(false);
      setIsEditing(false);
      onUpdated(res.data);
      notify.success('Batas tier loyalitas berhasil diperbarui.');
    } catch {
      notify.error('Terjadi gangguan jaringan saat menyimpan batas tier loyalitas.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>Program Loyalitas</CardTitle>
            <p className="text-xs text-ink-muted">
              Dihitung dari total belanja berstatus Lunas
            </p>
          </div>
          {canEdit && !isEditing ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={<Edit2 className="size-3.5" />}
              onClick={handleStartEdit}
            >
              Ubah
            </Button>
          ) : !canEdit ? (
            <span className="text-xs text-ink-muted">Hanya owner yang dapat mengubah</span>
          ) : null}
        </CardHeader>

        <CardContent className="p-4 md:p-6">
          {isEditing ? (
            <form onSubmit={handleOpenConfirm} className="space-y-4" noValidate>
              {/* Bronze (read-only) */}
              <div className="flex items-center justify-between gap-4 rounded-lg border border-line bg-subtle/40 px-4 py-3">
                <div className="flex items-center gap-3">
                  <LoyaltyBadge tier="BRONZE" size="sm" />
                  <span className="text-sm text-ink-muted">Mulai dari</span>
                </div>
                <span className="text-sm font-semibold text-ink tabular-nums">Rp 0</span>
              </div>

              {/* Silver */}
              <div className="grid grid-cols-1 sm:grid-cols-12 items-start gap-3 rounded-lg border border-line px-4 py-3">
                <div className="sm:col-span-5 flex items-center gap-3 pt-1.5">
                  <LoyaltyBadge tier="SILVER" size="sm" />
                  <span className="text-sm text-ink-muted">Minimal belanja</span>
                </div>
                <div className="sm:col-span-7 space-y-1">
                  <MoneyInput
                    value={silverValue}
                    onChange={(val) => {
                      setSilverValue(val);
                      if (fieldErrors.loyalty_silver_min) {
                        setFieldErrors((prev) => ({ ...prev, loyalty_silver_min: undefined }));
                      }
                    }}
                    disabled={isPreviewing || isSaving}
                    aria-label="Minimal belanja Silver"
                  />
                  {fieldErrors.loyalty_silver_min ? (
                    <p className="text-xs text-danger">{fieldErrors.loyalty_silver_min}</p>
                  ) : (
                    <p className="text-xs text-ink-muted">
                      Naik ke Silver setelah total belanja lunas &gt;= {formatRupiah(silverValue)}
                    </p>
                  )}
                </div>
              </div>

              {/* Gold */}
              <div className="grid grid-cols-1 sm:grid-cols-12 items-start gap-3 rounded-lg border border-line px-4 py-3">
                <div className="sm:col-span-5 flex items-center gap-3 pt-1.5">
                  <LoyaltyBadge tier="GOLD" size="sm" />
                  <span className="text-sm text-ink-muted">Minimal belanja</span>
                </div>
                <div className="sm:col-span-7 space-y-1">
                  <MoneyInput
                    value={goldValue}
                    onChange={(val) => {
                      setGoldValue(val);
                      if (fieldErrors.loyalty_gold_min) {
                        setFieldErrors((prev) => ({ ...prev, loyalty_gold_min: undefined }));
                      }
                    }}
                    disabled={isPreviewing || isSaving}
                    aria-label="Minimal belanja Gold"
                  />
                  {fieldErrors.loyalty_gold_min ? (
                    <p className="text-xs text-danger">{fieldErrors.loyalty_gold_min}</p>
                  ) : (
                    <p className="text-xs text-ink-muted">
                      Naik ke Gold setelah total belanja lunas &gt;= {formatRupiah(goldValue)}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-line/30">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isPreviewing || isSaving}
                  onClick={handleCancel}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  icon={<Save className="size-4" />}
                  isLoading={isPreviewing || isSaving}
                  disabled={!isDirty || isPreviewing || isSaving}
                  className="min-w-[116px]"
                >
                  {saveMorph === 'loading' || isPreviewing
                    ? 'Menyimpan...'
                    : saveMorph === 'success'
                      ? 'Tersimpan'
                      : saveMorph === 'error'
                        ? 'Gagal'
                        : 'Simpan'}
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4 rounded-lg border border-line bg-subtle/40 px-4 py-3">
                <LoyaltyBadge tier="BRONZE" size="sm" />
                <span className="text-sm font-semibold text-ink tabular-nums">Rp 0</span>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-lg border border-line px-4 py-3">
                <div>
                  <LoyaltyBadge tier="SILVER" size="sm" />
                  <p className="mt-1 text-xs text-ink-muted">
                    Naik ke Silver setelah total belanja lunas &gt;= {formatRupiah(settings.loyalty_silver_min)}
                  </p>
                </div>
                <span className="text-sm font-semibold text-ink tabular-nums">
                  {formatRupiah(settings.loyalty_silver_min)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-lg border border-line px-4 py-3">
                <div>
                  <LoyaltyBadge tier="GOLD" size="sm" />
                  <p className="mt-1 text-xs text-ink-muted">
                    Naik ke Gold setelah total belanja lunas &gt;= {formatRupiah(settings.loyalty_gold_min)}
                  </p>
                </div>
                <span className="text-sm font-semibold text-ink tabular-nums">
                  {formatRupiah(settings.loyalty_gold_min)}
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={confirmOpen}
        onClose={() => {
          if (!isSaving) setConfirmOpen(false);
        }}
        title="Hitung Ulang Tier Pelanggan?"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isSaving}
              onClick={() => setConfirmOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              isLoading={isSaving}
              disabled={isSaving}
              onClick={() => void handleConfirmSave()}
            >
              Simpan &amp; Hitung Ulang
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-sm text-ink">
          <p className="text-ink-muted">
            Semua tier pelanggan akan dihitung ulang berdasarkan batas baru:
          </p>
          {impact && (
            <div className="rounded-lg border border-line bg-subtle/50 p-3 space-y-1 text-xs">
              <p>
                Naik tier: <span className="font-semibold text-success">{impact.movedUp} pelanggan</span>
              </p>
              <p>
                Turun tier: <span className="font-semibold text-danger">{impact.movedDown} pelanggan</span>
              </p>
              <p className="text-ink-muted">
                Tetap: {impact.unchanged} dari {impact.total} pelanggan
              </p>
            </div>
          )}
        </div>
      </Dialog>
    </>
  );
}
