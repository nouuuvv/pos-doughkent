'use client';

import * as React from 'react';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  getMyPinResetStatusAction,
  requestPinResetAction,
  type MyPinResetStatus,
} from '@/app/actions/pin-reset';
import { notify } from '@/lib/notify';

interface ForgotPinDialogProps {
  open: boolean;
  onClose: () => void;
  initialUsername?: string;
  showUsernameInput: boolean;
}

export function ForgotPinDialog({
  open,
  onClose,
  initialUsername = '',
  showUsernameInput,
}: ForgotPinDialogProps) {
  const isAuthenticated = !showUsernameInput;
  const [username, setUsername] = React.useState(initialUsername);
  const [submitting, setSubmitting] = React.useState(false);
  const [submittedMsg, setSubmittedMsg] = React.useState<string | null>(null);
  const [authStatus, setAuthStatus] = React.useState<MyPinResetStatus>('none');
  const [prevOpen, setPrevOpen] = React.useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setUsername(initialUsername);
      setSubmittedMsg(null);
      setAuthStatus('none');
    }
  }

  // Authenticated context: check if a pending request already exists on open
  React.useEffect(() => {
    if (!open || !isAuthenticated) return;
    let active = true;
    const initId = window.setTimeout(async () => {
      const res = await getMyPinResetStatusAction();
      if (active && res.status === 'pending') {
        setAuthStatus('pending');
      }
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(initId);
    };
  }, [open, isAuthenticated]);

  // Authenticated context: poll every 5s while pending
  React.useEffect(() => {
    if (!open || !isAuthenticated || authStatus !== 'pending') return;
    let active = true;
    const id = window.setInterval(async () => {
      const res = await getMyPinResetStatusAction();
      if (active && res.status !== 'pending') {
        setAuthStatus(res.status);
      }
    }, 5_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [open, isAuthenticated, authStatus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (showUsernameInput && !username.trim()) {
      notify.error('Masukkan username Anda.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await requestPinResetAction(showUsernameInput ? username : undefined);
      if (res.success) {
        if (isAuthenticated) {
          setAuthStatus('pending');
        } else {
          setSubmittedMsg(res.message);
        }
      } else {
        notify.error(res.message || 'Gagal mengirim permintaan reset PIN.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const showStatusView =
    isAuthenticated && (authStatus === 'pending' || authStatus === 'approved' || authStatus === 'dismissed');

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Lupa PIN?"
      size="sm"
      footer={
        submittedMsg || showStatusView ? (
          <Button variant="primary" onClick={onClose}>
            Tutup
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={submitting}>
              Batal
            </Button>
            <Button
              type="submit"
              form="forgot-pin-form"
              variant="primary"
              isLoading={submitting}
            >
              Minta Reset PIN
            </Button>
          </>
        )
      }
    >
      {showStatusView ? (
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          {authStatus === 'pending' && (
            <>
              <Loader2 className="size-6 animate-spin text-accent" />
              <p className="text-sm font-medium text-ink">Menunggu persetujuan owner</p>
              <p className="text-xs text-ink-muted">
                Status diperbarui otomatis setiap 5 detik.
              </p>
            </>
          )}
          {authStatus === 'approved' && (
            <>
              <CheckCircle2 className="size-6 text-success" />
              <p className="text-sm font-medium text-ink">
                Permintaan disetujui. Ambil PIN sementara dari owner.
              </p>
            </>
          )}
          {authStatus === 'dismissed' && (
            <>
              <XCircle className="size-6 text-danger" />
              <p className="text-sm font-medium text-ink">
                Permintaan ditolak. Hubungi owner.
              </p>
            </>
          )}
        </div>
      ) : submittedMsg ? (
        <div className="space-y-2 text-sm">
          <p className="font-medium text-ink">{submittedMsg}</p>
          <p className="text-ink-muted">
            Hubungi owner atau manajer di toko untuk mengambil PIN sementara.
          </p>
        </div>
      ) : (
        <form id="forgot-pin-form" onSubmit={handleSubmit} className="space-y-3">
          <p className="text-sm text-ink-muted">
            Permintaan akan dikirim ke pemilik toko atau manajer untuk membuatkan PIN sementara.
          </p>
          {showUsernameInput && (
            <Input
              label="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              placeholder="rina.kasir"
              autoFocus
              required
            />
          )}
        </form>
      )}
    </Dialog>
  );
}
