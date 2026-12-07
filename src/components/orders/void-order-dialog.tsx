'use client';

import * as React from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useScreenLock } from '@/context/screen-lock-context';
import {
  VOID_REASONS,
  VOID_REASON_LABELS,
  voidOrderSchema,
  type VoidReason,
} from '@/lib/validation/void-order';
import { requestVoidAction, voidOrderAction } from '@/app/actions/order-void';
import { notify } from '@/lib/notify';

interface VoidOrderDialogProps {
  open: boolean;
  onClose: () => void;
  orderId: string;
  orderNumber: string;
  canVoidDirect: boolean;
  onCompleted?: () => void;
}

export function VoidOrderDialog({
  open,
  onClose,
  orderId,
  orderNumber,
  canVoidDirect,
  onCompleted,
}: VoidOrderDialogProps) {
  const { hasPin } = useScreenLock();
  const [reason, setReason] = React.useState<VoidReason>('SALAH_INPUT');
  const [note, setNote] = React.useState('');
  const [pin, setPin] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = voidOrderSchema.safeParse({ reason, note });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Periksa alasan pembatalan.');
      return;
    }

    setSubmitting(true);
    try {
      const res = canVoidDirect
        ? await voidOrderAction({
            orderId,
            reason: parsed.data.reason,
            note: parsed.data.note,
            pin: hasPin ? pin : undefined,
          })
        : await requestVoidAction({
            orderId,
            reason: parsed.data.reason,
            note: parsed.data.note,
          });

      if (!res.success) {
        setError(res.error || 'Gagal memproses pembatalan.');
        return;
      }

      notify.success(
        canVoidDirect
          ? `Transaksi ${orderNumber} dibatalkan.`
          : `Pengajuan pembatalan ${orderNumber} dikirim.`
      );
      setNote('');
      setPin('');
      onCompleted?.();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={canVoidDirect ? `Batalkan ${orderNumber}` : `Ajukan pembatalan ${orderNumber}`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button
            type="submit"
            form="void-order-form"
            variant="danger"
            isLoading={submitting}
          >
            {canVoidDirect ? 'Batalkan Transaksi' : 'Ajukan Pembatalan'}
          </Button>
        </>
      }
    >
      <form id="void-order-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <p className="text-xs text-ink-muted">
          Transaksi tidak dihitung di omzet dan level pelanggan. Ini tidak bisa diurungkan.
        </p>

        {error && (
          <p className="rounded-lg border border-danger/30 bg-danger-soft p-2.5 text-xs font-medium text-danger">
            {error}
          </p>
        )}

        <fieldset className="space-y-2">
          <legend className="text-xs font-medium text-ink-muted">Alasan pembatalan</legend>
          {VOID_REASONS.map((r) => (
            <label
              key={r}
              className="flex items-center gap-2.5 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink cursor-pointer"
            >
              <input
                type="radio"
                name="void_reason"
                value={r}
                checked={reason === r}
                onChange={() => {
                  setReason(r);
                  setError(null);
                }}
                className="accent-accent"
              />
              <span>{VOID_REASON_LABELS[r]}</span>
            </label>
          ))}
        </fieldset>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label htmlFor="void-note" className="text-xs font-medium text-ink-muted">
              Catatan {reason === 'LAINNYA' ? '(wajib)' : '(opsional)'}
            </label>
            <span className="text-[11px] text-ink-faint tabular-nums">{note.length}/200</span>
          </div>
          <textarea
            id="void-note"
            rows={2}
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Tambahkan keterangan singkat..."
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
          />
        </div>

        {canVoidDirect && hasPin && (
          <Input
            label="Konfirmasi PIN Anda (6 angka)"
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
          />
        )}
      </form>
    </Dialog>
  );
}
