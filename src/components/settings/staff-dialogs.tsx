'use client';

import * as React from 'react';
import { Check, Copy, MessageCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  checkUsernameAvailable,
  createStaff,
  resetStaffPassword,
  setStaffActive,
  updateStaff,
} from '@/app/actions/staff';
import { generateReadablePassword, STAFF_USERNAME_REGEX } from '@/lib/services/staff-validator';
import type { StaffProfileItem } from './staff-shift-section';

function normalizeWaPhone(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^0-9]/g, '');
  if (!digits) return null;
  return digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
}

export function OneTimePasswordDialog({
  open,
  onClose,
  fullName,
  username,
  phone,
  password,
}: {
  open: boolean;
  onClose: () => void;
  fullName: string;
  username: string;
  phone?: string | null;
  password: string;
}) {
  const [copied, setCopied] = React.useState(false);
  const waPhone = normalizeWaPhone(phone);
  const shareText = `Akun Kasir Puri Donuts\nNama: ${fullName}\nUsername: ${username}\nKata sandi: ${password}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Kata Sandi Karyawan"
      size="sm"
      footer={
        <Button variant="primary" className="w-full" onClick={onClose}>
          Selesai
        </Button>
      }
    >
      <div className="space-y-4 text-sm">
        <p className="text-ink-muted">
          Catat atau kirim kata sandi ini sekarang. Kata sandi tidak dapat dilihat lagi setelah jendela ini ditutup.
        </p>

        <div className="space-y-1.5 rounded-lg border border-line bg-subtle p-3">
          <div className="flex justify-between">
            <span className="text-xs text-ink-muted">Username</span>
            <span className="font-mono font-medium text-ink">{username}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-xs text-ink-muted">Kata sandi</span>
            <span className="font-mono font-semibold text-ink">{password}</span>
          </div>
        </div>

        <div className="flex gap-2">
          <Button
            variant="secondary"
            className="flex-1"
            icon={copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            onClick={handleCopy}
          >
            {copied ? 'Tersalin' : 'Salin'}
          </Button>
          {waPhone && (
            <a
              href={`https://wa.me/${waPhone}?text=${encodeURIComponent(shareText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm font-medium text-ink hover:bg-subtle"
            >
              <MessageCircle className="size-4" />
              <span>Kirim via WhatsApp</span>
            </a>
          )}
        </div>
      </div>
    </Dialog>
  );
}

export function AddStaffDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (created: {
    id: string;
    fullName: string;
    username: string;
    role: 'manager' | 'cashier';
    phone: string | null;
    password: string;
  }) => void;
}) {
  const [fullName, setFullName] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [role, setRole] = React.useState<'manager' | 'cashier'>('cashier');
  const [phone, setPhone] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [usernameHint, setUsernameHint] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    const clean = username.trim().toLowerCase();
    if (!STAFF_USERNAME_REGEX.test(clean)) return;
    const timer = setTimeout(async () => {
      const res = await checkUsernameAvailable(clean);
      setUsernameHint(res.available ? 'Username tersedia' : 'Username sudah dipakai');
    }, 350);
    return () => clearTimeout(timer);
  }, [username]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await createStaff({
        fullName,
        username,
        role,
        phone: phone.trim() || null,
        password,
      });
      if (!res.success || !res.data) {
        setError(res.error || 'Gagal menambah karyawan.');
        setFieldErrors(res.fieldErrors ?? {});
        return;
      }
      onCreated({
        id: res.data.id,
        fullName: res.data.fullName,
        username: res.data.username,
        role,
        phone: phone.trim() || null,
        password,
      });
      setFullName('');
      setUsername('');
      setRole('cashier');
      setPhone('');
      setPassword('');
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
      title="Tambah Karyawan"
      size="md"
      footer={
        <>
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="add-staff-form" variant="primary" isLoading={submitting}>
            Tambah Karyawan
          </Button>
        </>
      }
    >
      <form id="add-staff-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <p className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-xs font-medium text-danger">
            {error}
          </p>
        )}

        <Input
          label="Nama lengkap"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={fieldErrors.fullName}
          required
        />

        <Input
          label="Username"
          value={username}
          onChange={(e) => {
            const next = e.target.value.toLowerCase();
            setUsername(next);
            if (!STAFF_USERNAME_REGEX.test(next.trim())) setUsernameHint(null);
          }}
          placeholder="contoh: rina.kasir"
          error={fieldErrors.username}
          helperText={usernameHint ?? 'Huruf kecil, angka, titik, atau garis bawah (3–20 karakter).'}
          required
        />

        <div className="space-y-2">
          <p className="text-xs font-medium text-ink">Peran</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(
              [
                {
                  id: 'cashier' as const,
                  title: 'Kasir',
                  desc: 'Mencatat transaksi di kasir dan mengelola pelanggan.',
                },
                {
                  id: 'manager' as const,
                  title: 'Manajer',
                  desc: 'Mengelola produk, laporan penjualan, dan daftar karyawan.',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRole(opt.id)}
                className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                  role === opt.id
                    ? 'border-accent bg-accent-soft text-ink'
                    : 'border-line bg-surface text-ink-muted hover:bg-subtle'
                }`}
              >
                <p className="text-sm font-medium text-ink">{opt.title}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{opt.desc}</p>
              </button>
            ))}
          </div>
        </div>

        <Input
          label="No. WhatsApp (Opsional)"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="08xxxxxxxxxx"
        />

        <div className="space-y-1.5">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Input
                label="Kata sandi"
                type="text"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
                placeholder="Minimal 8 karakter"
                required
              />
            </div>
            <Button
              variant="secondary"
              icon={<RefreshCw className="size-4" />}
              onClick={() => setPassword(generateReadablePassword(12))}
            >
              Buat otomatis
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}

export function StaffDetailDrawer({
  staff,
  canManage,
  onClose,
  onUpdated,
  onPasswordReset,
}: {
  staff: StaffProfileItem | null;
  canManage: boolean;
  onClose: () => void;
  onUpdated: (patch: Partial<StaffProfileItem> & { id: string }) => void;
  onPasswordReset: (info: {
    fullName: string;
    username: string;
    phone?: string | null;
    password: string;
  }) => void;
}) {
  const [fullName, setFullName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [role, setRole] = React.useState<'manager' | 'cashier'>('cashier');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [confirmToggle, setConfirmToggle] = React.useState(false);

  const [syncId, setSyncId] = React.useState<string | null>(null);
  if (staff && staff.id !== syncId) {
    setSyncId(staff.id);
    setFullName(staff.full_name);
    setPhone(staff.phone ?? '');
    setRole(staff.role === 'manager' ? 'manager' : 'cashier');
    setError(null);
  }

  if (!staff) return null;
  const isOwnerRow = staff.role === 'owner';
  const isActive = staff.is_active !== false;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await updateStaff({
        id: staff.id,
        fullName,
        role,
        phone: phone.trim() || null,
      });
      if (!res.success) {
        setError(res.error || 'Gagal menyimpan perubahan.');
        return;
      }
      onUpdated({ id: staff.id, full_name: fullName.trim(), role, phone: phone.trim() || null });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleResetPwd = async () => {
    const newPwd = generateReadablePassword(12);
    setSaving(true);
    setError(null);
    try {
      const res = await resetStaffPassword(staff.id, newPwd);
      if (!res.success) {
        setError(res.error || 'Gagal mengatur ulang kata sandi.');
        return;
      }
      onPasswordReset({
        fullName: staff.full_name,
        username: staff.username || staff.full_name,
        phone: staff.phone,
        password: newPwd,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmToggle = async () => {
    setSaving(true);
    setError(null);
    try {
      const next = !isActive;
      const res = await setStaffActive(staff.id, next);
      if (!res.success) {
        setError(res.error || 'Gagal mengubah status karyawan.');
        setConfirmToggle(false);
        return;
      }
      onUpdated({ id: staff.id, is_active: next });
      setConfirmToggle(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Dialog
        open={Boolean(staff)}
        onClose={onClose}
        title={staff.full_name}
        side="right"
        footer={
          canManage && !isOwnerRow ? (
            <Button type="submit" form="edit-staff-form" variant="primary" isLoading={saving} className="w-full">
              Simpan Perubahan
            </Button>
          ) : undefined
        }
      >
        <div className="space-y-5">
          {error && (
            <p className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-xs font-medium text-danger">
              {error}
            </p>
          )}

          <form id="edit-staff-form" onSubmit={handleSave} className="space-y-4">
            <Input
              label="Nama lengkap"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={!canManage || isOwnerRow || saving}
              required
            />
            {staff.username && <Input label="Username" value={staff.username} disabled readOnly />}
            <Input
              label="No. WhatsApp"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={!canManage || isOwnerRow || saving}
            />
            {!isOwnerRow && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-ink">Peran</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['cashier', 'manager'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={!canManage || saving}
                      onClick={() => setRole(r)}
                      className={`h-10 rounded-lg border text-sm font-medium cursor-pointer disabled:opacity-50 ${
                        role === r
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-line bg-surface text-ink-muted hover:bg-subtle'
                      }`}
                    >
                      {r === 'manager' ? 'Manajer' : 'Kasir'}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>

          {canManage && !isOwnerRow && (
            <div className="space-y-2 border-t border-line pt-4">
              <Button
                variant="secondary"
                className="w-full"
                disabled={saving}
                onClick={handleResetPwd}
              >
                Reset kata sandi
              </Button>
              <Button
                variant={isActive ? 'danger' : 'secondary'}
                className="w-full"
                disabled={saving}
                onClick={() => setConfirmToggle(true)}
              >
                {isActive ? 'Nonaktifkan akun' : 'Aktifkan akun'}
              </Button>
            </div>
          )}
        </div>
      </Dialog>

      <Dialog
        open={confirmToggle}
        onClose={() => setConfirmToggle(false)}
        title={isActive ? 'Nonaktifkan karyawan?' : 'Aktifkan karyawan?'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" disabled={saving} onClick={() => setConfirmToggle(false)}>
              Batal
            </Button>
            <Button
              variant={isActive ? 'danger' : 'primary'}
              isLoading={saving}
              onClick={handleConfirmToggle}
            >
              {isActive ? 'Nonaktifkan' : 'Aktifkan'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          {isActive
            ? `${staff.full_name} akan langsung keluar dari sesi aktif dan tidak dapat masuk kembali.`
            : `${staff.full_name} akan dapat masuk kembali menggunakan username dan kata sandinya.`}
        </p>
      </Dialog>
    </>
  );
}
