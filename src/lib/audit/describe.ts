import type { AuditLogEntry } from '@/types/settings';

export const AUDIT_ACTIONS = {
  PIN_SET: 'pin_set',
  PIN_CHANGED: 'pin_changed',
  PIN_CHANGED_WITH_PASSWORD: 'pin_changed_with_password',
  PIN_RESET: 'pin_reset',
  PIN_UNLOCKED: 'pin_unlocked',
  PIN_RESET_REQUESTED: 'pin_reset_requested',
  PIN_RESET_APPROVED: 'pin_reset_approved',
  PIN_RESET_DISMISSED: 'pin_reset_dismissed',
  STAFF_CREATE: 'staff.create',
  STAFF_UPDATE: 'staff.update',
  STAFF_ACTIVATE: 'staff.activate',
  STAFF_DEACTIVATE: 'staff.deactivate',
  STAFF_RESET_PASSWORD: 'staff.reset_password',
  PERMISSIONS_UPDATE: 'permissions.update',
  SETTINGS_BUSINESS_PROFILE: 'settings.business_profile',
  SETTINGS_RECEIPT_CONFIG: 'settings.receipt_config',
  SETTINGS_OPERATIONAL_PREFERENCES: 'settings.operational_preferences',
  SETTINGS_LOYALTY_THRESHOLDS: 'settings.loyalty_thresholds',
  SETTINGS_PAYMENT_CONFIG: 'settings.payment_config',
  SETTINGS_WHATSAPP_TEMPLATES: 'settings.whatsapp_templates',
  ORDER_VOIDED: 'order_voided',
  ORDER_VOID_REQUESTED: 'order_void_requested',
  ORDER_VOID_APPROVED: 'order_void_approved',
  ORDER_VOID_REJECTED: 'order_void_rejected',
  PREORDER_CREATED: 'preorder_created',
  PREORDER_STATUS_CHANGED: 'preorder_status_changed',
  PREORDER_COMPLETED_UNPAID: 'preorder_completed_unpaid',
  PREORDER_SETTLED: 'preorder_settled',
  PREORDER_CANCELLED: 'preorder_cancelled',
} as const;

export type AuditActionKey = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];
export type AuditCategory = 'ALL' | 'staff' | 'permissions' | 'pin' | 'settings';

function pickTargetName(details: Record<string, unknown>): string {
  const name =
    (typeof details.full_name === 'string' && details.full_name.trim()) ||
    (typeof details.fullName === 'string' && details.fullName.trim()) ||
    (typeof details.username === 'string' && details.username.trim()) ||
    '';
  return name;
}

function summarizePermissions(details: Record<string, unknown>): string {
  const role = typeof details.role === 'string' ? details.role : '';
  const roleLabel = role === 'manager' ? 'Manajer' : role === 'cashier' ? 'Kasir' : role;
  const changed = Array.isArray(details.changed)
    ? details.changed.filter((x): x is string => typeof x === 'string')
    : [];
  const base = roleLabel ? `hak akses ${roleLabel}` : 'hak akses peran';
  return changed.length > 0 ? `${base} (${changed.join(', ')})` : base;
}

export function getAuditCategory(entry: Pick<AuditLogEntry, 'action' | 'target_type'>): Exclude<AuditCategory, 'ALL'> {
  if (entry.action.startsWith('pin_') || entry.target_type === 'pin') return 'pin';
  if (entry.target_type === 'role_permissions' || entry.action === AUDIT_ACTIONS.PERMISSIONS_UPDATE) {
    return 'permissions';
  }
  if (entry.target_type === 'staff' || entry.action.startsWith('staff.')) return 'staff';
  return 'settings';
}

export function describeAuditEntry(entry: AuditLogEntry): string {
  const actor = entry.actor_name?.trim() || 'Owner';
  const details = (entry.details ?? {}) as Record<string, unknown>;
  const targetName = pickTargetName(details);
  const isSelf = Boolean(entry.actor_id && entry.target_id && entry.actor_id === entry.target_id);

  switch (entry.action) {
    case AUDIT_ACTIONS.PIN_SET:
      if (isSelf || !targetName) return `${actor} mengganti PIN-nya`;
      return `${actor} menetapkan PIN untuk ${targetName}`;
    case AUDIT_ACTIONS.PIN_CHANGED:
      return `${actor} mengganti PIN-nya`;
    case AUDIT_ACTIONS.PIN_CHANGED_WITH_PASSWORD:
      return `${actor} mengganti PIN-nya dengan kata sandi`;
    case AUDIT_ACTIONS.PIN_RESET:
      return targetName
        ? `${actor} mereset PIN ${targetName}`
        : `${actor} mereset PIN karyawan`;
    case AUDIT_ACTIONS.PIN_UNLOCKED:
      return targetName
        ? `${actor} membuka kunci PIN ${targetName}`
        : `${actor} membuka kunci PIN karyawan`;
    case AUDIT_ACTIONS.PIN_RESET_REQUESTED:
      return `${targetName || actor} meminta reset PIN`;
    case AUDIT_ACTIONS.PIN_RESET_APPROVED:
      return targetName
        ? `${actor} menyetujui reset PIN ${targetName}`
        : `${actor} menyetujui permintaan reset PIN`;
    case AUDIT_ACTIONS.PIN_RESET_DISMISSED:
      return targetName
        ? `${actor} mengabaikan permintaan reset PIN ${targetName}`
        : `${actor} mengabaikan permintaan reset PIN`;
    case AUDIT_ACTIONS.STAFF_CREATE:
      return targetName
        ? `${actor} menambahkan karyawan ${targetName}`
        : `${actor} menambahkan karyawan baru`;
    case AUDIT_ACTIONS.STAFF_UPDATE:
      return targetName
        ? `${actor} memperbarui data karyawan ${targetName}`
        : `${actor} memperbarui data karyawan`;
    case AUDIT_ACTIONS.STAFF_ACTIVATE:
      return targetName
        ? `${actor} mengaktifkan akun ${targetName}`
        : `${actor} mengaktifkan kembali akun karyawan`;
    case AUDIT_ACTIONS.STAFF_DEACTIVATE:
      return targetName
        ? `${actor} menonaktifkan akun ${targetName}`
        : `${actor} menonaktifkan akun karyawan`;
    case AUDIT_ACTIONS.STAFF_RESET_PASSWORD:
      return targetName
        ? `${actor} mengatur ulang kata sandi ${targetName}`
        : `${actor} mengatur ulang kata sandi karyawan`;
    case AUDIT_ACTIONS.PERMISSIONS_UPDATE:
      return `${actor} mengubah ${summarizePermissions(details)}`;
    case AUDIT_ACTIONS.SETTINGS_BUSINESS_PROFILE:
      return `${actor} memperbarui profil toko`;
    case AUDIT_ACTIONS.SETTINGS_RECEIPT_CONFIG:
      return `${actor} memperbarui pengaturan struk`;
    case AUDIT_ACTIONS.SETTINGS_OPERATIONAL_PREFERENCES:
      return `${actor} memperbarui preferensi operasional`;
    case AUDIT_ACTIONS.SETTINGS_LOYALTY_THRESHOLDS:
      return `${actor} memperbarui batas tier loyalitas`;
    case AUDIT_ACTIONS.SETTINGS_PAYMENT_CONFIG:
      return `${actor} memperbarui metode pembayaran`;
    case AUDIT_ACTIONS.SETTINGS_WHATSAPP_TEMPLATES:
      return `${actor} mengubah template pesan WhatsApp`;
    case 'preorder_config_updated':
      return `${actor} memperbarui pengaturan pre-order`;
    case 'api_key_created':
      return `${actor} membuat kunci API ${typeof details.key_name === 'string' ? details.key_name : ''}`.trim();
    case 'api_key_updated':
      return `${actor} memperbarui kunci API ${typeof details.key_name === 'string' ? details.key_name : ''}`.trim();
    case 'api_key_suspended':
      return `${actor} mengunci sementara kunci API ${typeof details.key_name === 'string' ? details.key_name : ''}`.trim();
    case 'api_key_activated':
      return `${actor} mengaktifkan kembali kunci API ${typeof details.key_name === 'string' ? details.key_name : ''}`.trim();
    case 'api_key_revoked':
      return `${actor} mencabut kunci API ${typeof details.key_name === 'string' ? details.key_name : ''}`.trim();
    case 'api_key_rotated':
      return `${actor} memutar kunci API ${typeof details.key_name === 'string' ? details.key_name : ''}`.trim();
    case 'api_legacy_key_toggled':
      return details.enabled
        ? `${actor} mengaktifkan kunci API lama (.env)`
        : `${actor} menonaktifkan kunci API lama (.env)`;
    case AUDIT_ACTIONS.ORDER_VOIDED: {
      const num = typeof details.order_number === 'string' ? details.order_number : '';
      return num ? `${actor} membatalkan transaksi ${num}` : `${actor} membatalkan transaksi`;
    }
    case AUDIT_ACTIONS.ORDER_VOID_REQUESTED: {
      const num = typeof details.order_number === 'string' ? details.order_number : '';
      return num
        ? `${actor} mengajukan pembatalan transaksi ${num}`
        : `${actor} mengajukan pembatalan transaksi`;
    }
    case AUDIT_ACTIONS.ORDER_VOID_APPROVED: {
      const num = typeof details.order_number === 'string' ? details.order_number : '';
      return num
        ? `${actor} menyetujui pembatalan transaksi ${num}`
        : `${actor} menyetujui pembatalan transaksi`;
    }
    case AUDIT_ACTIONS.ORDER_VOID_REJECTED: {
      const num = typeof details.order_number === 'string' ? details.order_number : '';
      return num
        ? `${actor} menolak pembatalan transaksi ${num}`
        : `${actor} menolak pembatalan transaksi`;
    }
    case AUDIT_ACTIONS.PREORDER_CREATED: {
      const num = typeof details.order_number === 'string' ? details.order_number : '';
      return num ? `${actor} membuat pre-order ${num}` : `${actor} membuat pre-order`;
    }
    case AUDIT_ACTIONS.PREORDER_STATUS_CHANGED: {
      const num = typeof details.order_number === 'string' ? details.order_number : '';
      return num ? `${actor} memperbarui status pre-order ${num}` : `${actor} memperbarui status pre-order`;
    }
    case AUDIT_ACTIONS.PREORDER_COMPLETED_UNPAID: {
      const num = typeof details.order_number === 'string' ? details.order_number : '';
      return num
        ? `${actor} menandai pre-order ${num} selesai tanpa pembayaran`
        : `${actor} menandai pre-order selesai tanpa pembayaran`;
    }
    case AUDIT_ACTIONS.PREORDER_SETTLED: {
      const num = typeof details.order_number === 'string' ? details.order_number : '';
      return num ? `${actor} melunasi pre-order ${num}` : `${actor} melunasi pre-order`;
    }
    case AUDIT_ACTIONS.PREORDER_CANCELLED: {
      const num = typeof details.order_number === 'string' ? details.order_number : '';
      return num ? `${actor} membatalkan pre-order ${num}` : `${actor} membatalkan pre-order`;
    }
    default:
      if (process.env.NODE_ENV === 'development') {
        console.warn(`[audit] Unmapped audit action: "${entry.action}"`);
      }
      return `${actor} melakukan perubahan`;
  }
}

export function formatAuditTimeWib(iso: string): string {
  try {
    const d = new Date(iso);
    const parts = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')} WIB`;
  } catch {
    return iso;
  }
}
