'use client';

import * as React from 'react';
import { Download, KeyRound } from 'lucide-react';
import { usePwaInstall } from '@/context/pwa-install-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ChangePinDialog } from '@/components/profile/change-pin-dialog';
import { updateOwnProfileAction } from '@/app/actions/profile';
import { handleActionResult } from '@/lib/action-result';

export interface ProfileViewProps {
  fullName: string;
  phone: string;
  username: string;
  roleLabel: string;
  isOwner: boolean;
  hasPin: boolean;
  hasPassword: boolean;
}

export function ProfileView({
  fullName: initName,
  phone: initPhone,
  username: initUsername,
  roleLabel,
  isOwner,
  hasPin: initHasPin,
  hasPassword,
}: ProfileViewProps) {
  const [fullName, setFullName] = React.useState(initName);
  const [phone, setPhone] = React.useState(initPhone);
  const [username, setUsername] = React.useState(initUsername);
  const [saving, setSaving] = React.useState(false);

  const [hasPin, setHasPin] = React.useState(initHasPin);
  const [pinDialogOpen, setPinDialogOpen] = React.useState(false);
  const { canInstall, triggerInstall } = usePwaInstall();

  const initials = fullName
    .split(' ')
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await updateOwnProfileAction({
        fullName,
        phone,
        username: isOwner ? username : undefined,
      });
      handleActionResult(res, { success: 'Profil diperbarui.' });
    } finally {
      setSaving(false);
    }
  };

  const openPinDialog = () => {
    setPinDialogOpen(true);
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold text-ink">Profil Saya</h1>
      {(!fullName.trim() || fullName.includes('@')) && (
        <p className="rounded-lg border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-xs font-medium text-ink">
          Lengkapi nama Anda agar notifikasi dan riwayat aktivitas menampilkan nama lengkap.
        </p>
      )}

      <Card>
        <CardContent className="space-y-5">
          <div className="flex items-center gap-4 border-b border-line pb-4">
            <div className="flex size-12 items-center justify-center rounded-full bg-accent-soft text-base font-semibold text-accent">
              {initials || '?'}
            </div>
            <div>
              <p className="text-base font-semibold text-ink">{fullName}</p>
              <Badge className="mt-1">{roleLabel}</Badge>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <Input
              label="Nama lengkap"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
            <Input
              label="No. WhatsApp"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="08xxxxxxxxxx"
            />
            <Input
              label="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              disabled={!isOwner}
              helperText={
                isOwner
                  ? 'Diperlukan sebelum Anda dapat mengatur PIN.'
                  : 'Hubungi pemilik toko untuk mengubah username.'
              }
            />
            <Button type="submit" variant="primary" isLoading={saving}>
              Simpan Profil
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>PIN Masuk</CardTitle>
          <Button
            variant="secondary"
            size="sm"
            icon={<KeyRound className="size-4" />}
            disabled={!username.trim()}
            onClick={openPinDialog}
          >
            {hasPin ? 'Ganti PIN' : 'Buat PIN'}
          </Button>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-ink-muted">
            {hasPin
              ? 'PIN 6 angka aktif untuk masuk cepat di kasir.'
              : 'Belum ada PIN. Buat PIN 6 angka untuk masuk lebih cepat.'}
          </p>
        </CardContent>
      </Card>

      {canInstall && (
        <Card>
          <CardHeader>
            <CardTitle>Pasang aplikasi</CardTitle>
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="size-4" />}
              onClick={() => void triggerInstall()}
            >
              Pasang aplikasi
            </Button>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-ink-muted">
              Pasang Puri Donuts POS di layar utama untuk akses cepat layar penuh langsung ke Kasir.
            </p>
          </CardContent>
        </Card>
      )}

      <ChangePinDialog
        open={pinDialogOpen}
        onClose={() => setPinDialogOpen(false)}
        hasPin={hasPin}
        hasPassword={hasPassword}
        username={username}
        onSuccess={() => setHasPin(true)}
      />
    </div>
  );
}
