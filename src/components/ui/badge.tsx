import * as React from 'react';
import { Crown, Medal } from 'lucide-react';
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

const loyaltyStyles: Record<LoyaltyTier, string> = {
  BRONZE: 'bg-tier-bronze-bg text-tier-bronze-fg border-tier-bronze-border',
  SILVER: 'bg-tier-silver-bg text-tier-silver-fg border-tier-silver-border',
  GOLD: 'bg-tier-gold-bg text-tier-gold-fg border-tier-gold-border',
};

export function LoyaltyBadge({
  tier,
  size = 'sm',
}: {
  tier: LoyaltyTier;
  size?: 'sm' | 'md';
}) {
  const label = loyaltyLabel[tier] ?? tier;
  const Icon = tier === 'GOLD' ? Crown : Medal;
  const sizeClass = size === 'md' ? 'px-2.5 py-1 text-xs gap-1.5' : 'px-2 py-0.5 text-[11px] gap-1';
  const iconClass = size === 'md' ? 'size-3.5' : 'size-3';

  return (
    <span
      aria-label={`Tier ${label}`}
      className={`inline-flex items-center rounded border font-medium leading-none whitespace-nowrap ${sizeClass} ${loyaltyStyles[tier] ?? 'bg-subtle text-ink-muted border-line'}`}
    >
      <Icon aria-hidden="true" className={`${iconClass} shrink-0`} />
      <span>{label}</span>
    </span>
  );
}
