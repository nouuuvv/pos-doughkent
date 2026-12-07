'use client';

import * as React from 'react';
import { Copy, MessageCircle } from 'lucide-react';
import { useCan } from '@/context/user-context';
import {
  approvePinResetAction,
  dismissPinResetAction,
  listPinResetRequestsAction,
  restorePinResetAction,
  type PinResetRequestItem,
} from '@/app/actions/pin-reset';
import { collectNewResetRequests } from '@/lib/auth/pin-reset-polling';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { notify } from '@/lib/notify';

interface PinResetContextValue {
  canResetPin: boolean;
  requests: PinResetRequestItem[];
  loading: boolean;
  inboxOpen: boolean;
  setInboxOpen: (open: boolean) => void;
  actingId: string | null;
  refresh: () => Promise<void>;
  requestApprove: (item: PinResetRequestItem) => void;
  dismiss: (item: PinResetRequestItem) => Promise<void>;
}

const PinResetContext = React.createContext<PinResetContextValue | null>(null);

function toWaPhone(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  return digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
}

export function PinResetProvider({ children }: { children: React.ReactNode }) {
  const canResetPin = useCan('staff.reset_pin');
  const [requests, setRequests] = React.useState<PinResetRequestItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [inboxOpen, setInboxOpen] = React.useState(false);
  const [actingId, setActingId] = React.useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = React.useState<PinResetRequestItem | null>(null);
  const [revealed, setRevealed] = React.useState<{
    pin: string;
    fullName: string;
    username: string;
    phone: string | null;
  } | null>(null);

  const seenIdsRef = React.useRef<Set<string>>(new Set());
  const initializedRef = React.useRef(false);

  const refresh = React.useCallback(async () => {
    if (!canResetPin) return;
    setLoading(true);
    try {
      const res = await listPinResetRequestsAction();
      if (!res.success) {
        if (res.error) notify.error(res.error);
        return;
      }
      setRequests(res.data);
      const fresh = collectNewResetRequests(seenIdsRef.current, res.data, !initializedRef.current);
      initializedRef.current = true;
      for (const item of fresh) {
        notify.info(`${item.fullName} meminta reset PIN`, {
          action: { label: 'Buka', onClick: () => setInboxOpen(true) },
        });
      }
    } finally {
      setLoading(false);
    }
  }, [canResetPin]);

  React.useEffect(() => {
    if (!canResetPin) return;
    const initId = window.setTimeout(() => void refresh(), 0);
    const intervalId = window.setInterval(() => void refresh(), 15_000);
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearTimeout(initId);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
    };
  }, [canResetPin, refresh]);

  const handleConfirmApprove = async () => {
    if (!confirmTarget) return;
    setActingId(confirmTarget.id);
    try {
      const res = await approvePinResetAction(confirmTarget.id);
      if (res.success && res.data) {
        const approvedId = confirmTarget.id;
        setConfirmTarget(null);
        setRevealed(res.data);
        setRequests((prev) => prev.filter((x) => x.id !== approvedId));
      } else {
        notify.error(res.error || 'Gagal menyetujui permintaan reset PIN.');
      }
    } finally {
      setActingId(null);
    }
  };

  const handleCloseRevealed = () => {
    setRevealed(null);
    notify.success('PIN sementara dibuat.');
  };

  const dismiss = React.useCallback(async (item: PinResetRequestItem) => {
    setActingId(item.id);
    try {
      const res = await dismissPinResetAction(item.id);
      if (!res.success) {
        notify.error(res.error || 'Gagal mengabaikan permintaan.');
        return;
      }
      setRequests((prev) => prev.filter((x) => x.id !== item.id));
      notify.info(`Permintaan ${item.fullName} diabaikan`, {
        action: {
          label: 'Urungkan',
          onClick: () => {
            void (async () => {
              const restored = await restorePinResetAction(item.id);
              if (restored.success) {
                setRequests((prev) => [item, ...prev.filter((x) => x.id !== item.id)]);
                notify.success('Permintaan dikembalikan.');
              } else {
                notify.error(restored.error || 'Gagal mengembalikan permintaan.');
              }
            })();
          },
        },
      });
    } finally {
      setActingId(null);
    }
  }, []);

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
          `Halo ${revealed.fullName}, PIN sementara Anda untuk Puri Donuts adalah ${revealed.pin}. Segera ganti PIN setelah masuk.`
        )}`
      : null;

  const value = React.useMemo<PinResetContextValue>(
    () => ({
      canResetPin,
      requests,
      loading,
      inboxOpen,
      setInboxOpen,
      actingId,
      refresh,
      requestApprove: (item) => setConfirmTarget(item),
      dismiss,
    }),
    [canResetPin, requests, loading, inboxOpen, actingId, refresh, dismiss]
  );

  return (
    <PinResetContext.Provider value={value}>
      {children}

      <Dialog
        open={Boolean(confirmTarget)}
        onClose={() => {
          if (!actingId) setConfirmTarget(null);
        }}
        title={`Buat PIN sementara untuk ${confirmTarget?.fullName ?? ''}?`}
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirmTarget(null)}
              disabled={Boolean(actingId)}
            >
              Batal
            </Button>
            <Button
              variant="primary"
              isLoading={Boolean(actingId)}
              onClick={() => void handleConfirmApprove()}
            >
              Setujui
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          PIN sementara 6 angka akan dibuat untuk{' '}
          <span className="font-semibold text-ink">{confirmTarget?.fullName}</span>. Karyawan
          wajib membuat PIN baru saat masuk berikutnya.
        </p>
      </Dialog>

      <Dialog
        open={Boolean(revealed)}
        onClose={handleCloseRevealed}
        title="PIN Sementara"
        size="sm"
        footer={
          <Button variant="primary" onClick={handleCloseRevealed}>
            Selesai
          </Button>
        }
      >
        {revealed && (
          <div className="space-y-4">
            <div className="rounded-lg border border-line bg-subtle p-4 text-center">
              <p className="font-mono text-3xl font-semibold tracking-[0.25em] text-ink tabular-nums">
                {revealed.pin}
              </p>
            </div>
            <p className="text-xs text-ink-muted">
              PIN ini hanya tampil sekali. Karyawan akan diminta membuat PIN baru saat masuk.
            </p>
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
    </PinResetContext.Provider>
  );
}

export function usePinReset(): PinResetContextValue {
  const ctx = React.useContext(PinResetContext);
  if (!ctx) {
    return {
      canResetPin: false,
      requests: [],
      loading: false,
      inboxOpen: false,
      setInboxOpen: () => {},
      actingId: null,
      refresh: async () => {},
      requestApprove: () => {},
      dismiss: async () => {},
    };
  }
  return ctx;
}
