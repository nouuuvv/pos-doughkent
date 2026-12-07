import * as React from 'react';
import { ProductionStatus, PaymentStatus, LoyaltyTier } from '@/types';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  dot?: boolean;
}

const toneStyles: Record<BadgeTone, string> = {
  neutral: 'bg-subtle text-ink-muted',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
};

const dotStyles: Record<BadgeTone, string> = {
  neutral: 'bg-ink-faint',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

export function Badge({ children, className = '', tone = 'neutral', dot = false, ...props }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium leading-tight whitespace-nowrap ${toneStyles[tone]} ${className}`}
      {...props}
    >
      {dot && <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${dotStyles[tone]}`} />}
      {children}
    </span>
  );
}

const productionStatus: Record<ProductionStatus, [BadgeTone, string]> = {
  PENDING: ['warning', 'Pending'],
  IN_PRODUCTION: ['warning', 'Produksi'],
  READY: ['success', 'Siap Diambil'],
  COMPLETED: ['neutral', 'Selesai'],
};

export function ProductionStatusBadge({ status }: { status: ProductionStatus }) {
  const [tone, label] = productionStatus[status] ?? ['neutral', status];
  return <Badge tone={tone} dot>{label}</Badge>;
}

const paymentStatus: Record<PaymentStatus, [BadgeTone, string]> = {
  PAID: ['success', 'Lunas'],
  UNPAID: ['danger', 'Belum Bayar'],
  PARTIAL: ['warning', 'Sebagian'],
  VOID: ['danger', 'Batal'],
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const [tone, label] = paymentStatus[status] ?? ['neutral', status];
  return <Badge tone={tone} dot>{label}</Badge>;
}

const loyaltyLabel: Record<LoyaltyTier, string> = { GOLD: 'Gold', SILVER: 'Silver', BRONZE: 'Bronze' };

// Tiers are not a status, so they stay neutral rather than borrowing status colors.
export function LoyaltyBadge({ tier }: { tier: LoyaltyTier }) {
  return <Badge>{loyaltyLabel[tier] ?? tier}</Badge>;
}
