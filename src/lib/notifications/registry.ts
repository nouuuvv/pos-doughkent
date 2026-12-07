import type { UserRole } from '@/types/database.types';
import { canAccessHref } from '../auth/menu.ts';
import type { PermissionMatrix } from '../auth/permissions.ts';
import { formatVoidNotificationBody } from '../format/person-name.ts';

export type NotificationSeverity = 'info' | 'success' | 'warning' | 'critical';

export type NotificationAudienceSpec =
  | { kind: 'pin_approvers' }
  | { kind: 'user'; userId: string }
  | { kind: 'role'; role: UserRole };

export interface NotificationRenderOutput {
  title: string;
  body: string | null;
  link: string | null;
}

export interface NotificationTypeDef {
  severity: NotificationSeverity;
  audience: 'pin_approvers' | 'target_user' | 'role_users';
  actionable: boolean;
  toast: boolean;
  dedupeMinutes?: number;
  render: (data: Record<string, unknown>) => NotificationRenderOutput;
}

function str(data: Record<string, unknown>, key: string, fallback = ''): string {
  const v = data[key];
  return typeof v === 'string' && v.trim() ? v.trim() : fallback;
}

export const NOTIFICATION_TYPES = {
  pin_reset_requested: {
    severity: 'warning',
    audience: 'pin_approvers',
    actionable: true,
    toast: true,
    dedupeMinutes: 10,
    render: (data) => {
      const name = str(data, 'fullName', 'Karyawan');
      const reqId = str(data, 'requestId');
      return {
        title: `${name} meminta reset PIN`,
        body: 'Setujui untuk membuat PIN sementara atau abaikan.',
        link: reqId ? `/settings?tab=tim&request=${reqId}` : '/settings?tab=tim',
      };
    },
  },
  pin_reset_approved: {
    severity: 'success',
    audience: 'target_user',
    actionable: false,
    toast: true,
    render: () => ({
      title: 'Permintaan reset PIN disetujui. Ambil PIN sementara dari owner.',
      body: 'Gunakan PIN sementara untuk masuk lalu buat PIN baru.',
      link: '/profile',
    }),
  },
  pin_reset_dismissed: {
    severity: 'info',
    audience: 'target_user',
    actionable: false,
    toast: false,
    render: () => ({
      title: 'Permintaan reset PIN diabaikan.',
      body: 'Hubungi owner atau manajer jika masih membutuhkan bantuan.',
      link: '/profile',
    }),
  },
  pin_reset_by_owner: {
    severity: 'warning',
    audience: 'target_user',
    actionable: false,
    toast: true,
    render: () => ({
      title: 'PIN Anda direset. Buat PIN baru saat masuk.',
      body: 'Hubungi pemilik toko untuk mendapatkan PIN sementara.',
      link: '/profile',
    }),
  },
  account_locked: {
    severity: 'warning',
    audience: 'pin_approvers',
    actionable: true,
    toast: true,
    dedupeMinutes: 30,
    render: (data) => {
      const name = str(data, 'fullName', str(data, 'username', 'Karyawan'));
      const uid = str(data, 'userId');
      return {
        title: `Akun ${name} terkunci karena terlalu banyak PIN salah.`,
        body: 'Buka kunci agar karyawan dapat masuk kembali.',
        link: uid ? `/settings?tab=tim&staff=${uid}` : '/settings?tab=tim',
      };
    },
  },
  permissions_changed: {
    severity: 'info',
    audience: 'role_users',
    actionable: false,
    toast: true,
    render: () => ({
      title: 'Hak akses Anda diperbarui.',
      body: 'Menu dan fitur yang tersedia telah disesuaikan.',
      link: null,
    }),
  },
  order_void_requested: {
    severity: 'warning',
    audience: 'pin_approvers',
    actionable: true,
    toast: true,
    render: (data) => {
      const name = str(data, 'requesterName', 'Kasir');
      const num = str(data, 'orderNumber', '');
      const orderId = str(data, 'orderId');
      const amount = typeof data.totalAmount === 'number' ? data.totalAmount : null;
      return {
        title: `${name} mengajukan pembatalan ${num}`.trim(),
        body: formatVoidNotificationBody(amount, str(data, 'reasonLabel')),
        link: orderId ? `/orders?order=${orderId}` : '/orders',
      };
    },
  },
  order_void_approved: {
    severity: 'success',
    audience: 'target_user',
    actionable: false,
    toast: true,
    render: (data) => {
      const num = str(data, 'orderNumber', 'transaksi');
      const orderId = str(data, 'orderId');
      return {
        title: `Pembatalan ${num} disetujui.`,
        body: 'Transaksi telah ditandai dibatalkan.',
        link: orderId ? `/orders?order=${orderId}` : '/orders',
      };
    },
  },
  order_void_rejected: {
    severity: 'info',
    audience: 'target_user',
    actionable: false,
    toast: true,
    render: (data) => {
      const num = str(data, 'orderNumber', 'transaksi');
      const orderId = str(data, 'orderId');
      return {
        title: `Pengajuan pembatalan ${num} ditolak.`,
        body: 'Transaksi tetap berlaku.',
        link: orderId ? `/orders?order=${orderId}` : '/orders',
      };
    },
  },
  order_voided: {
    severity: 'warning',
    audience: 'pin_approvers',
    actionable: false,
    toast: true,
    render: (data) => {
      const actor = str(data, 'actorName', 'Staf');
      const num = str(data, 'orderNumber', 'transaksi');
      const reason = str(data, 'reasonLabel', '');
      const orderId = str(data, 'orderId');
      return {
        title: reason ? `${actor} membatalkan ${num}: ${reason}` : `${actor} membatalkan ${num}`,
        body: 'Transaksi tidak dihitung di omzet dan level pelanggan.',
        link: orderId ? `/orders?order=${orderId}` : '/orders',
      };
    },
  },
  // Future daily digest hook: a scheduled job ("Besok ada N pesanan") can emit a
  // `preorder_daily_digest` notification here without adding cron to the app runtime.
  preorder_created: {
    severity: 'info',
    audience: 'pin_approvers',
    actionable: false,
    toast: true,
    render: (data) => {
      const customer = str(data, 'customerName', 'Pelanggan');
      const schedule = str(data, 'scheduleLabel', '');
      const amount = typeof data.totalAmount === 'number' ? data.totalAmount : null;
      const orderId = str(data, 'orderId');
      const amtStr = amount ? `Rp ${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}` : '';
      const bodyParts = [customer, schedule, amtStr].filter(Boolean);
      return {
        title: 'Pre-order baru diterima',
        body: bodyParts.join(' - '),
        link: orderId ? `/preorders?order=${orderId}` : '/preorders',
      };
    },
  },
  preorder_cancelled: {
    severity: 'warning',
    audience: 'pin_approvers',
    actionable: false,
    toast: true,
    render: (data) => {
      const actor = str(data, 'actorName', 'Staf');
      const num = str(data, 'orderNumber', 'pre-order');
      const orderId = str(data, 'orderId');
      return {
        title: `${actor} membatalkan pre-order ${num}`,
        body: str(data, 'reasonLabel', 'Pre-order dibatalkan sebelum pelunasan.'),
        link: orderId ? `/preorders?order=${orderId}` : '/preorders',
      };
    },
  },
} as const satisfies Record<string, NotificationTypeDef>;

export type NotificationTypeKey = keyof typeof NOTIFICATION_TYPES;

export interface CandidateRecipient {
  id: string;
  role: UserRole;
  is_active: boolean;
  hasResetPinPermission?: boolean;
}

/**
 * Pure recipient resolver for unit tests and server-side dispatch.
 * Excludes inactive users and the actor themselves.
 */
export function resolveRecipientIds(
  candidates: CandidateRecipient[],
  audience: NotificationAudienceSpec,
  actorId?: string | null
): string[] {
  return candidates
    .filter((c) => {
      if (!c.is_active) return false;
      if (actorId && c.id === actorId) return false;
      if (audience.kind === 'user') return c.id === audience.userId;
      if (audience.kind === 'role') return c.role === audience.role;
      // pin_approvers: owner or manager with staff.reset_pin
      if (c.role === 'owner') return true;
      return c.role === 'manager' && Boolean(c.hasResetPinPermission);
    })
    .map((c) => c.id);
}

/**
 * Drops a notification link if the recipient cannot access that route.
 */
export function resolveNotificationLinkForRecipient(
  link: string | null,
  role: UserRole,
  matrix: PermissionMatrix
): string | null {
  if (!link) return null;
  return canAccessHref(link, role, matrix) ? link : null;
}

export interface ToastCandidate {
  id: string;
  type: string;
  read_at: string | null;
  resolved_at: string | null;
}

/**
 * Pure helper for toast suppression (e.g. during POS checkout) and ID dedupe.
 */
export function selectToastableNotifications<T extends ToastCandidate>(
  items: T[],
  toastedIds: Set<string>,
  suppressed: boolean
): { toToast: T[]; deferred: T[] } {
  const toToast: T[] = [];
  const deferred: T[] = [];

  for (const item of items) {
    if (toastedIds.has(item.id) || item.read_at || item.resolved_at) continue;
    const def = NOTIFICATION_TYPES[item.type as NotificationTypeKey];
    if (!def?.toast) continue;
    if (suppressed) {
      deferred.push(item);
    } else {
      toastedIds.add(item.id);
      toToast.push(item);
    }
  }
  return { toToast, deferred };
}
