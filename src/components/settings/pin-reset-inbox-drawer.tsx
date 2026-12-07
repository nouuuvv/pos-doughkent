'use client';

import * as React from 'react';
import { Check, Copy, MessageCircle, X } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import {
  approvePinResetAction,
  dismissPinResetAction,
  listPinResetRequestsAction,
  type PinResetRequestItem,
} from '@/app/actions/pin-reset';
import { formatRoleLabel } from '@/lib/auth/roles';
import { notify } from '@/lib/notify';

interface PinResetInboxDrawerProps {
  open: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

function formatRelativeTime(iso: string): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr} jam lalu`;
}

function toWaPhone(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

export function PinResetInboxDrawer({ open, onClose, onChanged }: PinResetInboxDrawerProps) {
  const [items, setItems] = React.useState<PinResetRequestItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [confirmTarget, setConfirmTarget] = React.useState<PinResetRequestItem | null>(null);
  const [actingId, setActingId] = React.useState<string | null>(null);
  const [revealed, setRevealed] = React.useState<{
    pin: string;
    fullName: string;
    username: string;
    phone: string | null;
  } | null>(null);

  React.useEffect(() => {
    if (!open) return;
    let active = true;
    const id = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await listPinResetRequestsAction();
        if (active && res.success) setItems(res.data);
      } finally {
        if (active) setLoading(false);
      }
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(id);
    };
  }, [open]);

  const handleApprove = async () => {
    if (!confirmTarget) return;
    setActingId(confirmTarget.id);
    try {
      const res = await approvePinResetAction(confirmTarget.id);
      if (res.success && res.data) {
        setConfirmTarget(null);
        setRevealed(res.data);
        setItems((prev) => prev.filter((item) => item.id !== confirmTarget.id));
        onChanged?.();
      } else {
        notify.error(res.error || 'Gagal menyetujui permintaan.');
      }
    } finally {
      setActingId(null);
    }
  };

  const handleDismiss = async (item: PinResetRequestItem) => {
    setActingId(item.id);
    try {
      const res = await dismissPinResetAction(item.id);
      if (res.success) {
        setItems((prev) => prev.filter((x) => x.id !== item.id));
        notify.success('Permintaan diabaikan.');
        onChanged?.();
      } else {
        notify.error(res.error || 'Gagal mengabaikan permintaan.');
      }
    } finally {
      setActingId(null);
    }
  };

  const handleCopy = async () => {
    if (!revealed) return;
    try {
      await navigator.clipboard.writeText(revealed.pin);
      notify.success('PIN sementara disalin.');
    } catch {
      notify.error('Gagal menyalin PIN.');
    }
  };

  const waPhone = revealed ? toWaPhone(revealed.phone) : null;
  const waHref =
    revealed && waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(
          `Halo ${revealed.fullName}, PIN sementara Anda untuk Puri Donuts adalah ${revealed.pin}. Segera ganti setelah masuk.`
        )}`
      : null;

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title="Permintaan Reset PIN"
        side="right"
        size="md"
      >
        {loading ? (
          <p className="py-8 text-center text-sm text-ink-muted">Memuat permintaan...</p>
        ) : items.length === 0 ? (
          <EmptyState message="Belum ada permintaan reset PIN." />
        ) : (
          <ul className="divide-y divide-line">
            {items.map((item) => (
              <li key={item.id} className="flex flex-col gap-3 py-3 first:pt-0">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-ink">{item.fullName}</p>
                    <p className="text-xs text-ink-muted">
                      @{item.username} • {formatRelativeTime(item.requestedAt)}
                    </p>
                  </div>
                  <Badge>{formatRoleLabel(item.role)}</Badge>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<Check className="size-3.5" />}
                    disabled={actingId === item.id}
                    onClick={() => setConfirmTarget(item)}
                  >
                    Setujui
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<X className="size-3.5" />}
                    isLoading={actingId === item.id}
                    onClick={() => void handleDismiss(item)}
                  >
                    Abaikan
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Dialog>

      <Dialog
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        title="Setujui reset PIN?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmTarget(null)}>
              Batal
            </Button>
            <Button
              variant="primary"
              isLoading={Boolean(actingId)}
              onClick={() => void handleApprove()}
            >
              Buat PIN Sementara
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          PIN baru sementara akan dibuat untuk{' '}
          <span className="font-semibold text-ink">{confirmTarget?.fullName}</span>. Mereka
          wajib mengganti PIN saat masuk berikutnya.
        </p>
      </Dialog>

      <Dialog
        open={Boolean(revealed)}
        onClose={() => setRevealed(null)}
        title="PIN Sementara"
        size="sm"
        footer={
          <Button variant="primary" onClick={() => setRevealed(null)}>
            Selesai
          </Button>
        }
      >
        {revealed && (
          <div className="space-y-4">
            <p className="text-sm text-ink-muted">
              Berikan PIN ini ke <span className="font-semibold text-ink">{revealed.fullName}</span>.
              PIN hanya ditampilkan sekali dan harus diganti saat masuk.
            </p>
            <div className="rounded-lg border border-line bg-subtle p-4 text-center">
              <p className="font-mono text-2xl font-semibold tracking-widest text-ink tabular-nums">
                {revealed.pin}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={<Copy className="size-4" />}
                onClick={() => void handleCopy()}
              >
                Salin
              </Button>
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-subtle"
                >
                  <MessageCircle className="size-4 text-success" />
                  Kirim via WhatsApp
                </a>
              )}
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
