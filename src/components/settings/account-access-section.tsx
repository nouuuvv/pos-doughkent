'use client';

import * as React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface AccountAccessSectionProps {
  displayName: string;
  email: string | null;
  roleLabel: string;
  roleCode: string;
}

const ROLE_MATRIX = [
  {
    role: 'Owner / Pemilik',
    permissions: 'Akses penuh: melihat & mengubah profil toko, preferensi operasional, dan konfigurasi struk.',
  },
  {
    role: 'Manajer Operasional',
    permissions: 'Melihat seluruh konfigurasi toko, daftar karyawan, serta operasional harian POS.',
  },
  {
    role: 'Kasir Toko',
    permissions: 'Melihat informasi profil toko, preferensi operasional, dan melakukan test print struk.',
  },
];

export function AccountAccessSection({
  displayName,
  email,
  roleLabel,
  roleCode,
}: AccountAccessSectionProps) {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle>Akun yang Sedang Login</CardTitle>
            <p className="text-xs text-ink-muted">
              Informasi sesi aktif Anda yang terautentikasi melalui Supabase Auth SSR.
            </p>
          </div>
        </CardHeader>
        <CardContent className="p-4 md:p-6">
          <dl className="grid grid-cols-1 md:grid-cols-3 gap-5 text-sm">
            <div className="space-y-1">
              <dt className="text-xs font-medium text-ink-muted">Nama Pengguna</dt>
              <dd className="text-ink font-semibold">{displayName}</dd>
            </div>
            <div className="space-y-1">
              <dt className="text-xs font-medium text-ink-muted">Email Akun</dt>
              <dd className="text-ink font-medium">{email || 'Tidak tersedia'}</dd>
            </div>
            <div className="space-y-1">
              <dt className="text-xs font-medium text-ink-muted">Role Akses</dt>
              <dd className="flex items-center gap-2">
                <Badge>
                  {roleLabel}
                </Badge>
                <span className="text-xs font-mono text-ink-muted">({roleCode})</span>
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle>Matriks Hak Akses Role</CardTitle>
            <p className="text-xs text-ink-muted">
              Otorisasi ditegakkan di server dan PostgreSQL Row Level Security (RLS).
            </p>
          </div>
        </CardHeader>
        <CardContent className="p-4 md:p-6">
          <div className="divide-y divide-line/30 border border-line/60 rounded-lg">
            {ROLE_MATRIX.map((item) => (
              <div key={item.role} className="p-4 space-y-1">
                <p className="text-sm font-semibold text-ink">{item.role}</p>
                <p className="text-xs text-ink-muted">{item.permissions}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
