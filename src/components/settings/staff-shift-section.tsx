'use client';

import * as React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatRoleLabel } from '@/lib/auth/roles';
import type { UserRole } from '@/types/database.types';

export interface StaffProfileItem {
  id: string;
  full_name: string;
  role: UserRole;
  created_at: string;
}

interface StaffShiftSectionProps {
  canViewStaff: boolean;
  staffList: StaffProfileItem[];
}

export function StaffShiftSection({ canViewStaff, staffList }: StaffShiftSectionProps) {
  if (!canViewStaff) {
    return (
      <Card>
        <CardContent className="p-6 text-center space-y-2">
          
          <p className="text-sm font-medium text-ink">
            Akses Terbatas untuk Owner &amp; Manajer
          </p>
          <p className="text-xs text-ink-muted max-w-md mx-auto">
            Daftar akun karyawan hanya dapat dilihat oleh Owner dan Manajer Operasional.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <CardTitle>Daftar Karyawan Terdaftar</CardTitle>
              <Badge>
                {staffList.length} Akun
              </Badge>
            </div>
            <p className="text-xs text-ink-muted">
              Data staf aktif yang tercatat pada tabel <code>public.profiles</code>.
            </p>
          </div>
        </CardHeader>
        <CardContent className="p-4 md:p-6">
          {staffList.length === 0 ? (
            <p className="text-sm text-ink-muted">Belum ada data karyawan.</p>
          ) : (
            <div className="divide-y divide-line/30 border border-line/60 rounded-lg">
              {staffList.map((staff) => (
                <div
                  key={staff.id}
                  className="p-3.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-ink truncate">{staff.full_name}</p>
                    <p className="text-xs text-ink-muted font-mono truncate">
                      {staff.id}
                    </p>
                  </div>
                  <Badge className="shrink-0">
                    {formatRoleLabel(staff.role)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="bg-subtle">
        <CardContent className="p-4 md:p-5 text-xs text-ink-muted space-y-1.5">
          <p className="font-semibold text-ink">Catatan Pengembangan Lanjutan</p>
          <p>
            Penambahan akun karyawan baru, penonaktifan status akun (<code>is_active</code>), dan aturan shift kasir memerlukan penyesuaian skema database dan Supabase Auth Admin pada fase terpisah.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
