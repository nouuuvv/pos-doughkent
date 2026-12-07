import * as React from 'react';
import { SectionHeading } from '@/components/ui/section-heading';
import { SettingsShell } from '@/components/settings/settings-shell';
import type { StaffProfileItem } from '@/components/settings/staff-shift-section';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth/server-user';
import { formatRoleLabel, isManagerOrOwner, isOwner } from '@/lib/auth/roles';
import { getStoreSettings } from '@/lib/services/settings-service';
import type { AuditLogEntry, StoreSettings } from '@/types/settings';

export const metadata = {
  title: 'Pengaturan | Puri Donuts Operasional',
  description: 'Pusat konfigurasi profil toko, struk kasir, preferensi operasional, dan hak akses.',
};

export default async function SettingsPage() {
  const currentUser = await getCurrentUser();
  const canEdit = isOwner(currentUser?.role);
  const canViewStaff = isManagerOrOwner(currentUser?.role);
  const userRoleLabel = formatRoleLabel(currentUser?.role);
  const userRoleCode = currentUser?.role ?? 'cashier';
  const displayName = currentUser?.displayName ?? 'Staf Kasir';
  const userEmail = currentUser?.user.email ?? null;

  let initialSettings: StoreSettings | null = null;
  let initialError: string | null = null;
  let staffList: StaffProfileItem[] = [];
  let auditLogs: AuditLogEntry[] = [];

  try {
    const supabase = await createClient();
    initialSettings = await getStoreSettings(supabase);

    if (canViewStaff) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, role, username, phone, is_active, created_at')
        .order('created_at', { ascending: true });

      if (profiles) {
        staffList = profiles as unknown as StaffProfileItem[];
      }
    }

    if (canEdit) {
      const { data: logs } = await (
        supabase as unknown as {
          from: (t: string) => {
            select: (c: string) => {
              order: (col: string, opts: { ascending: boolean }) => {
                limit: (n: number) => Promise<{ data: AuditLogEntry[] | null }>;
              };
            };
          };
        }
      )
        .from('audit_logs')
        .select('id, created_at, actor_id, actor_name, action, target_type, target_id, details')
        .order('created_at', { ascending: false })
        .limit(100);

      if (logs) {
        auditLogs = logs;
      }
    }
  } catch (err) {
    initialError =
      err instanceof Error ? err.message : 'Gagal mengambil pengaturan toko dari server.';
  }

  return (
    <div className="space-y-6">
      <SectionHeading title="Pengaturan" />

      <SettingsShell
        initialSettings={initialSettings}
        initialError={initialError}
        canEdit={canEdit}
        canViewStaff={canViewStaff}
        userRoleLabel={userRoleLabel}
        userRoleCode={userRoleCode}
        displayName={displayName}
        userEmail={userEmail}
        staffList={staffList}
        auditLogs={auditLogs}
      />
    </div>
  );
}
