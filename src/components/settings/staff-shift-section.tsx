'use client';

import * as React from 'react';
import { Check, Lock, Plus, Search, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { formatRoleLabel } from '@/lib/auth/roles';
import { usePinReset } from '@/context/pin-reset-context';
import type { UserRole } from '@/types/database.types';
import { AddStaffDialog, OneTimePasswordDialog, StaffDetailDrawer } from './staff-dialogs';

export interface StaffProfileItem {
  id: string;
  full_name: string;
  role: UserRole;
  username?: string | null;
  phone?: string | null;
  is_active?: boolean;
  created_at: string;
}

interface StaffShiftSectionProps {
  canViewStaff: boolean;
  canManageStaff?: boolean;
  staffList: StaffProfileItem[];
}

type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

const STATUS_OPTIONS: readonly { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Semua' },
  { value: 'ACTIVE', label: 'Aktif' },
  { value: 'INACTIVE', label: 'Nonaktif' },
];

export function StaffShiftSection({
  canViewStaff,
  canManageStaff = false,
  staffList: initialStaffList,
}: StaffShiftSectionProps) {
  const [staffList, setStaffList] = React.useState<StaffProfileItem[]>(initialStaffList);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>('ALL');
  const [addOpen, setAddOpen] = React.useState(false);
  const [selectedStaff, setSelectedStaff] = React.useState<StaffProfileItem | null>(null);
  const [oneTimeSecret, setOneTimeSecret] = React.useState<{
    fullName: string;
    username: string;
    phone?: string | null;
    password: string;
  } | null>(null);
  const { requests: pinResetRequests, actingId, requestApprove, dismiss } = usePinReset();
  const pendingByUserId = React.useMemo(
    () => new Set(pinResetRequests.map((r) => r.userId)),
    [pinResetRequests]
  );

  const filtered = React.useMemo(() => {
    const q = search.toLowerCase().trim();
    return staffList.filter((s) => {
      const active = s.is_active !== false;
      if (statusFilter === 'ACTIVE' && !active) return false;
      if (statusFilter === 'INACTIVE' && active) return false;
      if (!q) return true;
      return (
        s.full_name.toLowerCase().includes(q) ||
        (s.username?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [staffList, search, statusFilter]);

  if (!canViewStaff) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
          <Lock className="size-6 text-ink-muted" />
          <p className="text-sm font-medium text-ink">Akses terbatas</p>
          <p className="text-xs text-ink-muted">
            Daftar karyawan hanya dapat dilihat oleh pemilik toko atau manajer.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-ink">Karyawan</h2>
        {canManageStaff && (
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setAddOpen(true)}>
            Tambah Karyawan
          </Button>
        )}
      </div>

      {pinResetRequests.length > 0 && (
        <div className="space-y-2 rounded-lg border border-warning/30 bg-warning-soft p-3">
          {pinResetRequests.map((req) => (
            <div
              key={req.id}
              className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-sm font-medium text-ink">
                <span className="font-semibold">{req.fullName}</span> meminta reset PIN
              </p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  icon={<Check className="size-3.5" />}
                  disabled={actingId === req.id}
                  onClick={() => requestApprove(req)}
                >
                  Setujui
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<X className="size-3.5" />}
                  isLoading={actingId === req.id}
                  onClick={() => void dismiss(req)}
                >
                  Abaikan
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex-1">
          <Input
            icon={<Search />}
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau username"
            aria-label="Cari karyawan"
          />
        </div>
        <Segmented
          options={STATUS_OPTIONS}
          value={statusFilter}
          onChange={setStatusFilter}
          aria-label="Filter status karyawan"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface">
          <EmptyState message="Tidak ada karyawan yang cocok." />
        </div>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
          {filtered.map((staff) => {
            const active = staff.is_active !== false;
            const initials = staff.full_name
              .split(' ')
              .slice(0, 2)
              .map((w) => w.charAt(0).toUpperCase())
              .join('');

            return (
              <li key={staff.id}>
                <button
                  type="button"
                  onClick={() => setSelectedStaff(staff)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-subtle cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-subtle text-xs font-semibold text-ink-muted">
                      {initials || '?'}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{staff.full_name}</p>
                      {staff.username && (
                        <p className="truncate font-mono text-xs text-ink-muted">@{staff.username}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {pendingByUserId.has(staff.id) && (
                      <Badge tone="warning">Minta reset PIN</Badge>
                    )}
                    <Badge>{formatRoleLabel(staff.role)}</Badge>
                    <Badge tone={active ? 'success' : 'neutral'} dot>
                      {active ? 'Aktif' : 'Nonaktif'}
                    </Badge>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {canManageStaff && (
        <AddStaffDialog
          open={addOpen}
          onClose={() => setAddOpen(false)}
          onCreated={(created) => {
            setStaffList((prev) => [
              ...prev,
              {
                id: created.id,
                full_name: created.fullName,
                username: created.username,
                role: created.role,
                phone: created.phone,
                is_active: true,
                created_at: new Date().toISOString(),
              },
            ]);
            setOneTimeSecret({
              fullName: created.fullName,
              username: created.username,
              phone: created.phone,
              password: created.password,
            });
          }}
        />
      )}

      <StaffDetailDrawer
        staff={selectedStaff}
        canManage={canManageStaff}
        onClose={() => setSelectedStaff(null)}
        onUpdated={(patch) => {
          setStaffList((prev) =>
            prev.map((s) => (s.id === patch.id ? { ...s, ...patch } : s))
          );
          setSelectedStaff((prev) => (prev && prev.id === patch.id ? { ...prev, ...patch } : prev));
        }}
        onPasswordReset={(info) => setOneTimeSecret(info)}
      />

      {oneTimeSecret && (
        <OneTimePasswordDialog
          open={Boolean(oneTimeSecret)}
          onClose={() => setOneTimeSecret(null)}
          fullName={oneTimeSecret.fullName}
          username={oneTimeSecret.username}
          phone={oneTimeSecret.phone}
          password={oneTimeSecret.password}
        />
      )}
    </div>
  );
}
