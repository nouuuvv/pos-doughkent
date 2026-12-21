'use client';

import * as React from 'react';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { PinPad } from '@/components/auth/pin-pad';
import { ForgotPinDialog } from '@/components/auth/forgot-pin-dialog';
import { useUser } from '@/context/user-context';
import { useStoreSettings } from '@/context/store-settings-context';
import { unlockWithPinAction } from '@/app/actions/screen-lock';

const CART_DRAFT_KEY = 'pos-cart-draft';

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function hasCartDraftItems(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(CART_DRAFT_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { items?: unknown[] };
    return Array.isArray(parsed.items) && parsed.items.length > 0;
  } catch {
    return false;
  }
}

export function LockScreen({ onUnlocked }: { onUnlocked: () => void }) {
  const { currentUser, logout } = useUser();
  const store = useStoreSettings();
  const [pin, setPin] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [shakeKey, setShakeKey] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = React.useState<number | null>(null);
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  const [confirmSwitch, setConfirmSwitch] = React.useState(false);
  const [forgotOpen, setForgotOpen] = React.useState(false);

  React.useEffect(() => {
    if (!lockedUntil) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (t >= lockedUntil) setLockedUntil(null);
    }, 500);
    return () => window.clearInterval(id);
  }, [lockedUntil]);

  const remainingMs = lockedUntil ? Math.max(0, lockedUntil - nowMs) : 0;
  const isLocked = remainingMs > 0;

  const displayName = currentUser?.displayName || 'Kasir';
  const initials = displayName
    .split(' ')
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');

  const handleComplete = async (entered: string) => {
    if (submitting || isLocked) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await unlockWithPinAction(entered);
      if (res.status === 'ok') {
        onUnlocked();
        return;
      }
      setPin('');
      setShakeKey((k) => k + 1);
      if (res.status === 'locked') {
        setLockedUntil(new Date(res.lockedUntil).getTime());
        setNowMs(Date.now());
        setError('Terlalu banyak percobaan gagal.');
      } else if (res.status === 'invalid') {
        setError(`PIN salah. Sisa percobaan: ${res.attemptsLeft}`);
      } else {
        setError(res.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const performSwitchUser = async () => {
    try {
      window.sessionStorage.removeItem(CART_DRAFT_KEY);
    } catch {
      // Ignore
    }
    await logout();
  };

  const handleSwitchClick = () => {
    if (hasCartDraftItems()) {
      setConfirmSwitch(true);
    } else {
      void performSwitchUser();
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bg p-4">
      <div className="w-full max-w-sm space-y-6 rounded-lg border border-line bg-surface p-6">
        <div className="flex flex-col items-center gap-2 text-center">
          {store?.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={store.logo_url}
              alt={store.store_name}
              className="h-10 w-auto object-contain"
            />
          ) : (
            <div className="flex size-10 items-center justify-center rounded-lg bg-accent text-xs font-semibold text-on-accent">
              PD
            </div>
          )}
          <p className="text-xs font-medium text-ink-muted">{store?.store_name || 'Puri Donuts'}</p>

          <div className="mt-2 flex size-12 items-center justify-center rounded-full bg-accent-soft text-base font-semibold text-accent">
            {initials || '?'}
          </div>
          <h1 className="text-base font-semibold text-ink">{displayName}</h1>
          <p className="text-xs text-ink-muted">Masukkan PIN untuk membuka layar</p>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-center text-xs font-medium text-danger"
          >
            {isLocked ? `Coba lagi dalam ${formatCountdown(remainingMs)}` : error}
          </p>
        )}

        <PinPad
          value={pin}
          onChange={setPin}
          onComplete={handleComplete}
          disabled={submitting || isLocked}
          shakeKey={shakeKey}
        />

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setForgotOpen(true)}
            className="w-full text-center text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
          >
            Lupa PIN?
          </button>
          <Button
            variant="ghost"
            size="sm"
            icon={<LogOut className="size-4" />}
            onClick={handleSwitchClick}
            className="w-full"
          >
            Ganti pengguna
          </Button>
        </div>
      </div>

      <ForgotPinDialog
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        showUsernameInput={false}
      />

      <Dialog
        open={confirmSwitch}
        onClose={() => setConfirmSwitch(false)}
        title="Ganti pengguna?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmSwitch(false)}>
              Batal
            </Button>
            <Button variant="danger" onClick={() => void performSwitchUser()}>
              Keluar &amp; Kosongkan
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          Pesanan yang belum selesai di keranjang akan dikosongkan.
        </p>
      </Dialog>
    </div>
  );
}
