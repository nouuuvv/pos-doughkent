'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { PinKeypad } from '@/components/auth/pin-keypad';
import { Button } from '@/components/ui/button';
import { createOwnPinAction } from '@/app/actions/profile';
import { logoutAction } from '@/app/login/actions';
import { pinPolicy } from '@/lib/auth/pin';
import { notify } from '@/lib/notify';

export default function ForceNewPinPage() {
  const router = useRouter();
  const [phase, setPhase] = React.useState<'new' | 'confirm'>('new');
  const [firstPin, setFirstPin] = React.useState('');
  const [value, setValue] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [shakeKey, setShakeKey] = React.useState(0);
  const [submitting, setSubmitting] = React.useState(false);

  const handleComplete = async (entered: string) => {
    setError(null);
    if (phase === 'new') {
      const check = pinPolicy(entered);
      if (!check.valid) {
        setError(check.error || 'PIN tidak memenuhi syarat.');
        setValue('');
        setShakeKey((k) => k + 1);
        return;
      }
      setFirstPin(entered);
      setValue('');
      setPhase('confirm');
      return;
    }

    if (entered !== firstPin) {
      setError('PIN konfirmasi tidak cocok. Ulangi lagi.');
      setValue('');
      setPhase('new');
      setFirstPin('');
      setShakeKey((k) => k + 1);
      return;
    }

    setSubmitting(true);
    try {
      const res = await createOwnPinAction(entered);
      if (!res.success) {
        setError(res.error || 'Gagal menyimpan PIN baru.');
        setValue('');
        setPhase('new');
        setFirstPin('');
        return;
      }
      notify.success('PIN baru berhasil disimpan.');
      router.replace('/pos');
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bg p-4">
      <div className="w-full max-w-sm space-y-6 rounded-lg border border-line bg-surface p-6">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-semibold text-ink">
            {phase === 'new' ? 'Buat PIN baru' : 'Ulangi PIN baru'}
          </h1>
          <p className="text-sm text-ink-muted">
            {phase === 'new'
              ? 'Masukkan 6 angka PIN baru Anda.'
              : 'Masukkan kembali 6 angka PIN yang sama.'}
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-center text-xs font-medium text-danger"
          >
            {error}
          </p>
        )}

        <PinKeypad
          value={value}
          onChange={setValue}
          onComplete={handleComplete}
          disabled={submitting}
          shakeKey={shakeKey}
        />

        <Button
          variant="ghost"
          size="sm"
          icon={<LogOut className="size-4" />}
          onClick={() => void logoutAction()}
          className="w-full"
        >
          Keluar
        </Button>
      </div>
    </div>
  );
}
