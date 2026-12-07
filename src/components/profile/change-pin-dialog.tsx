'use client';

import * as React from 'react';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PinKeypad } from '@/components/auth/pin-keypad';
import {
  changeOwnPinAction,
  changePinWithPasswordAction,
  createOwnPinAction,
} from '@/app/actions/profile';
import {
  getMyPinResetStatusAction,
  requestPinResetAction,
  type MyPinResetStatus,
} from '@/app/actions/pin-reset';
import { pinPolicy } from '@/lib/auth/pin';
import { notify } from '@/lib/notify';

interface ChangePinDialogProps {
  open: boolean;
  onClose: () => void;
  hasPin: boolean;
  hasPassword: boolean;
  username: string;
  onSuccess: () => void;
}

type Step = 'current' | 'new' | 'confirm' | 'password' | 'request_reset';

export function ChangePinDialog({
  open,
  onClose,
  hasPin,
  hasPassword,
  username,
  onSuccess,
}: ChangePinDialogProps) {
  const [step, setStep] = React.useState<Step>(hasPin ? 'current' : 'new');
  const [currentPin, setCurrentPin] = React.useState('');
  const [newPin, setNewPin] = React.useState('');
  const [pinInput, setPinInput] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [pwNewPin, setPwNewPin] = React.useState('');
  const [pwConfirmPin, setPwConfirmPin] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [resetStatus, setResetStatus] = React.useState<MyPinResetStatus>('none');
  const [prevOpen, setPrevOpen] = React.useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setStep(hasPin ? 'current' : 'new');
      setCurrentPin('');
      setNewPin('');
      setPinInput('');
      setPassword('');
      setPwNewPin('');
      setPwConfirmPin('');
      setError(null);
      setResetStatus('none');
    }
  }

  React.useEffect(() => {
    if (!open || step !== 'request_reset') return;
    let active = true;
    const initId = window.setTimeout(async () => {
      const res = await getMyPinResetStatusAction();
      if (active && res.status === 'pending') setResetStatus('pending');
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(initId);
    };
  }, [open, step]);

  React.useEffect(() => {
    if (!open || step !== 'request_reset' || resetStatus !== 'pending') return;
    let active = true;
    const id = window.setInterval(async () => {
      const res = await getMyPinResetStatusAction();
      if (active && res.status !== 'pending') setResetStatus(res.status);
    }, 5_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [open, step, resetStatus]);

  const handlePinComplete = async (entered: string) => {
    setError(null);
    if (step === 'current') {
      setCurrentPin(entered);
      setPinInput('');
      setStep('new');
      return;
    }
    if (step === 'new') {
      const check = pinPolicy(entered, username);
      if (!check.valid) {
        setError(check.error || 'PIN tidak memenuhi syarat.');
        setPinInput('');
        return;
      }
      setNewPin(entered);
      setPinInput('');
      setStep('confirm');
      return;
    }
    if (entered !== newPin) {
      setError('PIN konfirmasi tidak cocok.');
      setPinInput('');
      setStep('new');
      setNewPin('');
      return;
    }

    setSaving(true);
    try {
      const res = hasPin
        ? await changeOwnPinAction(currentPin, entered)
        : await createOwnPinAction(entered);
      if (!res.success) {
        setError(res.error || 'Gagal menyimpan PIN.');
        setPinInput('');
        setStep(hasPin ? 'current' : 'new');
        return;
      }
      onSuccess();
      onClose();
      notify.success('PIN diganti.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = pinPolicy(pwNewPin, username);
    if (!check.valid) {
      setError(check.error || 'PIN tidak memenuhi syarat.');
      return;
    }
    if (pwNewPin !== pwConfirmPin) {
      setError('PIN konfirmasi tidak cocok.');
      return;
    }
    setSaving(true);
    try {
      const res = await changePinWithPasswordAction(password, pwNewPin);
      if (!res.success) {
        setError(res.error || 'Gagal mengganti PIN.');
        return;
      }
      onSuccess();
      onClose();
      notify.success('PIN diganti.');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestReset = async () => {
    setSaving(true);
    try {
      const res = await requestPinResetAction();
      if (res.success) {
        setResetStatus('pending');
      } else {
        setError(res.message || 'Gagal mengirim permintaan reset PIN.');
      }
    } finally {
      setSaving(false);
    }
  };

  const title =
    step === 'current'
      ? 'Masukkan PIN saat ini'
      : step === 'new'
        ? 'Masukkan PIN baru'
        : step === 'confirm'
          ? 'Ulangi PIN baru'
          : step === 'password'
            ? 'Ganti PIN dengan Kata Sandi'
            : 'Minta Reset PIN';

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={title}
      size="sm"
    >
      <div className="space-y-4">
        {error && (
          <p className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-center text-xs font-medium text-danger">
            {error}
          </p>
        )}

        {step === 'password' ? (
          <form onSubmit={handlePasswordSubmit} className="space-y-3">
            <Input
              label="Kata sandi akun"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <Input
              label="PIN baru (6 angka)"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pwNewPin}
              onChange={(e) => setPwNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              required
            />
            <Input
              label="Ulangi PIN baru"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pwConfirmPin}
              onChange={(e) => setPwConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              required
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setError(null);
                  setStep('current');
                }}
                disabled={saving}
              >
                Kembali
              </Button>
              <Button type="submit" variant="primary" isLoading={saving}>
                Simpan PIN Baru
              </Button>
            </div>
          </form>
        ) : step === 'request_reset' ? (
          resetStatus === 'pending' || resetStatus === 'approved' || resetStatus === 'dismissed' ? (
            <div className="flex flex-col items-center gap-3 py-4 text-center">
              {resetStatus === 'pending' && (
                <>
                  <Loader2 className="size-6 animate-spin text-accent" />
                  <p className="text-sm font-medium text-ink">Menunggu persetujuan owner</p>
                  <p className="text-xs text-ink-muted">Status diperbarui otomatis setiap 5 detik.</p>
                </>
              )}
              {resetStatus === 'approved' && (
                <>
                  <CheckCircle2 className="size-6 text-success" />
                  <p className="text-sm font-medium text-ink">
                    Permintaan disetujui. Ambil PIN sementara dari owner.
                  </p>
                </>
              )}
              {resetStatus === 'dismissed' && (
                <>
                  <XCircle className="size-6 text-danger" />
                  <p className="text-sm font-medium text-ink">
                    Permintaan ditolak. Hubungi owner.
                  </p>
                </>
              )}
              <Button variant="primary" size="sm" onClick={onClose}>
                Tutup
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-ink-muted">
                Akun Anda tidak memiliki kata sandi. Kirim permintaan reset PIN ke pemilik toko untuk mendapatkan PIN sementara.
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setStep('current')} disabled={saving}>
                  Kembali
                </Button>
                <Button variant="primary" onClick={handleRequestReset} isLoading={saving}>
                  Minta reset PIN ke owner
                </Button>
              </div>
            </div>
          )
        ) : (
          <>
            <PinKeypad
              value={pinInput}
              onChange={setPinInput}
              onComplete={handlePinComplete}
              disabled={saving}
            />
            {step === 'current' && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep(hasPassword ? 'password' : 'request_reset');
                }}
                className="w-full text-center text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                Lupa PIN lama?
              </button>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
