'use client';

import * as React from 'react';
import { AlertTriangle, ArrowLeft, Info } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Money } from '@/components/ui/money';
import { Skeleton } from '@/components/ui/empty-state';
import { PinKeypad } from '@/components/auth/pin-keypad';
import { useCan, useUser } from '@/context/user-context';
import { useScreenLock } from '@/context/screen-lock-context';
import {
  approveVoidAction,
  getVoidRequestDetailsAction,
  rejectVoidAction,
  withdrawVoidRequestAction,
  type VoidRequestDetail,
} from '@/app/actions/order-void';
import { VOID_REASON_LABELS } from '@/lib/validation/void-order';
import { formatRelativeDateId } from '@/lib/format/relative-time';
import { notify } from '@/lib/notify';

interface VoidReviewDialogProps {
  requestId: string;
  onClose: () => void;
  onResolved?: () => void;
}

export function VoidReviewDialog({ requestId, onClose, onResolved }: VoidReviewDialogProps) {
  const { currentUser } = useUser();
  const canVoid = useCan('orders.void');
  const { hasPin } = useScreenLock();

  const [detail, setDetail] = React.useState<VoidRequestDetail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [rejectMode, setRejectMode] = React.useState(false);
  const [rejectNote, setRejectNote] = React.useState('');
  const [pinStep, setPinStep] = React.useState(false);
  const [pin, setPin] = React.useState('');
  const [acting, setActing] = React.useState<'approve' | 'reject' | 'withdraw' | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    void getVoidRequestDetailsAction({ requestId }).then((res) => {
      if (!active) return;
      if (res.success) {
        setDetail(res.data ?? null);
        setError(res.data ? null : 'Pengajuan ini sudah ditarik atau tidak lagi berlaku.');
      } else {
        setError(res.error || 'Gagal memuat detail permintaan.');
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [requestId, reloadTick]);

  const isRequester = Boolean(detail && currentUser?.user.id === detail.requestedBy);
  const canAct = Boolean(
    detail &&
      detail.status === 'PENDING' &&
      detail.paymentStatus !== 'VOID' &&
      canVoid &&
      !isRequester
  );

  const submitApprove = async (enteredPin?: string) => {
    if (!detail) return;
    setActing('approve');
    try {
      const res = await approveVoidAction(detail.id, enteredPin);
      if (!res.success) {
        notify.error(res.error || 'Gagal menyetujui pembatalan.');
        setPin('');
        return;
      }
      notify.success(`Transaksi ${detail.orderNumber} dibatalkan.`);
      onResolved?.();
      onClose();
    } finally {
      setActing(null);
    }
  };

  const handleApproveClick = () => {
    if (hasPin && !pinStep) {
      setPin('');
      setPinStep(true);
      return;
    }
    void submitApprove(hasPin ? pin : undefined);
  };

  const handleReject = async () => {
    if (!detail) return;
    if (!rejectMode) {
      setRejectMode(true);
      return;
    }
    setActing('reject');
    try {
      const res = await rejectVoidAction(detail.id, rejectNote);
      if (!res.success) {
        notify.error(res.error || 'Gagal menolak pembatalan.');
        return;
      }
      notify.success('Pengajuan pembatalan ditolak.');
      onResolved?.();
      onClose();
    } finally {
      setActing(null);
    }
  };

  const handleWithdraw = async () => {
    if (!detail) return;
    setActing('withdraw');
    try {
      const res = await withdrawVoidRequestAction(detail.id);
      if (!res.success) {
        notify.error(res.error || 'Gagal menarik pengajuan.');
        return;
      }
      notify.success('Pengajuan pembatalan ditarik.');
      onResolved?.();
      onClose();
    } finally {
      setActing(null);
    }
  };

  return (
    <Dialog
      open={true}
      onClose={() => {
        if (!acting) onClose();
      }}
      title="Permintaan pembatalan"
      size="md"
      footer={
        pinStep ? undefined : canAct ? (
          <>
            <Button
              variant="secondary"
              className="w-full sm:w-auto"
              isLoading={acting === 'reject'}
              disabled={acting !== null}
              onClick={() => void handleReject()}
            >
              {rejectMode ? 'Konfirmasi Tolak' : 'Tolak'}
            </Button>
            <Button
              variant="danger"
              className="w-full sm:w-auto"
              isLoading={acting === 'approve'}
              disabled={acting !== null}
              onClick={handleApproveClick}
            >
              Setujui dan batalkan
            </Button>
          </>
        ) : isRequester && detail?.status === 'PENDING' ? (
          <>
            <Button variant="secondary" className="w-full sm:w-auto" onClick={onClose} disabled={acting !== null}>
              Tutup
            </Button>
            <Button
              variant="danger"
              className="w-full sm:w-auto"
              isLoading={acting === 'withdraw'}
              onClick={() => void handleWithdraw()}
            >
              Tarik pengajuan
            </Button>
          </>
        ) : (
          <Button variant="primary" className="w-full sm:w-auto" onClick={onClose}>
            Tutup
          </Button>
        )
      }
    >
      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : error || !detail ? (
        <div className="space-y-3 py-6 text-center">
          <p className="text-sm text-ink-muted">
            {error || 'Pengajuan ini sudah ditarik atau tidak lagi berlaku.'}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setLoading(true);
              setError(null);
              setReloadTick((t) => t + 1);
            }}
          >
            Coba lagi
          </Button>
        </div>
      ) : pinStep ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => {
              setPinStep(false);
              setPin('');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
          >
            <ArrowLeft className="size-4" />
            <span>Kembali ke ringkasan</span>
          </button>
          <p className="text-center text-sm text-ink-muted">
            Masukkan PIN Anda untuk menyetujui pembatalan{' '}
            <span className="font-semibold text-ink">{detail.orderNumber}</span>
          </p>
          <PinKeypad
            value={pin}
            onChange={setPin}
            onComplete={(entered) => void submitApprove(entered)}
            disabled={acting !== null}
          />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Header identity */}
          <div className="flex items-center gap-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning">
              <AlertTriangle className="size-4" />
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <Avatar name={detail.requesterName} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{detail.requesterName}</p>
                <p className="text-xs text-ink-muted">{formatRelativeDateId(detail.createdAt)}</p>
              </div>
            </div>
          </div>

          {detail.status !== 'PENDING' && (
            <div className="rounded-lg border border-line bg-subtle p-3 text-xs text-ink-muted">
              Sudah diproses oleh{' '}
              <span className="font-semibold text-ink">{detail.resolvedByName || 'Owner'}</span>:{' '}
              {detail.status === 'APPROVED' ? 'Disetujui' : 'Ditolak'}
              {detail.resolvedAt ? `, ${formatRelativeDateId(detail.resolvedAt)}` : ''}.
            </div>
          )}

          {/* Hero Total */}
          <div className="text-center py-2">
            <p className="text-xs font-medium text-ink-muted">Total transaksi</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight text-ink tabular-nums">
              <Money value={detail.totalAmount} />
            </p>
          </div>

          {/* 2x2 Meta Grid */}
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-line bg-subtle/50 p-3 text-xs">
            <div>
              <p className="text-ink-muted">Transaksi</p>
              <p className="mt-0.5 font-mono font-semibold text-ink">{detail.orderNumber}</p>
            </div>
            <div>
              <p className="text-ink-muted">Waktu</p>
              <p className="mt-0.5 font-medium text-ink">
                {formatRelativeDateId(detail.orderCreatedAt)}
              </p>
            </div>
            <div>
              <p className="text-ink-muted">Pelanggan</p>
              <p className="mt-0.5 font-medium text-ink">{detail.customerName}</p>
            </div>
            <div>
              <p className="text-ink-muted">Metode</p>
              <p className="mt-0.5 font-medium text-ink">{detail.paymentMethod}</p>
            </div>
          </div>

          {/* Compact Item List (scroll after 6) */}
          <ul className="max-h-44 divide-y divide-line overflow-y-auto text-sm">
            {detail.items.map((item, idx) => (
              <li key={idx} className="flex items-center justify-between py-1.5">
                <span className="text-ink">
                  {item.quantity}x {item.name}
                </span>
                <span className="font-medium text-ink-muted tabular-nums">
                  <Money value={item.subtotal} />
                </span>
              </li>
            ))}
          </ul>

          {/* Warning-soft Reason Panel */}
          <div className="rounded-lg border border-warning/25 bg-warning-soft p-3 text-xs space-y-1">
            <p className="font-semibold text-ink">{VOID_REASON_LABELS[detail.reason]}</p>
            {detail.note && <p className="text-ink-muted">{detail.note}</p>}
          </div>

          {canAct && (
            <p className="flex items-start gap-2 text-xs text-ink-muted">
              <Info className="mt-0.5 size-4 shrink-0 text-ink-muted" />
              <span>
                Jika disetujui, transaksi tidak dihitung di omzet dan level pelanggan. Ini tidak bisa
                diurungkan.
              </span>
            </p>
          )}

          {rejectMode && canAct && (
            <Input
              label="Alasan penolakan (opsional)"
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="Contoh: Transaksi sudah benar"
              maxLength={200}
            />
          )}
        </div>
      )}
    </Dialog>
  );
}
