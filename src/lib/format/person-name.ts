import type { UserRole } from '../../types/database.types.ts';

const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Owner',
  manager: 'Manajer',
  cashier: 'Kasir',
};

/**
 * Returns a person's display name for notifications, audit logs, and drawers.
 * Never returns an email address; falls back to the role label ("Owner", "Manajer", "Kasir").
 */
export function formatPersonName(
  fullName: string | null | undefined,
  role?: UserRole | null
): string {
  const clean = fullName?.trim() ?? '';
  if (clean && !clean.includes('@')) {
    return clean;
  }
  return ROLE_LABELS[role ?? 'owner'] ?? 'Owner';
}

export function formatVoidNotificationBody(
  totalAmount: number | null | undefined,
  reasonLabel: string | null | undefined
): string {
  const parts: string[] = [];
  if (typeof totalAmount === 'number' && Number.isFinite(totalAmount) && totalAmount > 0) {
    const formatted = Math.round(totalAmount)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    parts.push(`Rp ${formatted}`);
  }
  if (reasonLabel?.trim()) {
    parts.push(reasonLabel.trim());
  }
  return parts.length > 0 ? parts.join(' - ') : 'Periksa dan setujui atau tolak pembatalan.';
}
