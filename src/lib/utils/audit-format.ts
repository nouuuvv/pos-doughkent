import type { AuditLogEntry } from '@/types/settings';

export type AuditCategory = 'ALL' | 'staff' | 'permissions' | 'settings';

export function getAuditCategory(targetType: string): Exclude<AuditCategory, 'ALL'> {
  if (targetType === 'staff') return 'staff';
  if (targetType === 'role_permissions') return 'permissions';
  return 'settings';
}

export function formatAuditSentence(entry: AuditLogEntry): string {
  const actor = entry.actor_name || 'Owner';
  const details = entry.details || {};

  switch (entry.action) {
    case 'staff.create':
      return `${actor} menambahkan karyawan ${String(details.fullName || details.username || '')}`.trim();
    case 'staff.update':
      return `${actor} memperbarui data karyawan ${String(details.fullName || '')}`.trim();
    case 'staff.deactivate':
      return `${actor} menonaktifkan akun karyawan`;
    case 'staff.activate':
      return `${actor} mengaktifkan kembali akun karyawan`;
    case 'staff.reset_password':
      return `${actor} mengatur ulang kata sandi karyawan`;
    case 'permissions.update':
      return `${actor} mengubah hak akses peran`;
    case 'settings.business_profile':
      return `${actor} memperbarui profil toko`;
    case 'settings.receipt_config':
      return `${actor} memperbarui pengaturan struk`;
    case 'settings.operational_preferences':
      return `${actor} memperbarui preferensi operasional`;
    case 'settings.payment_config':
      return `${actor} memperbarui metode pembayaran`;
    default:
      return `${actor} melakukan perubahan (${entry.action})`;
  }
}
