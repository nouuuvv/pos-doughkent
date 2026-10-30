import * as React from 'react';
import { ProductionStatus, PaymentStatus, LoyaltyTier } from '@/types';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?:
    | 'default'
    | 'pending'
    | 'in-production'
    | 'ready'
    | 'completed'
    | 'paid'
    | 'unpaid'
    | 'gold'
    | 'silver'
    | 'bronze';
  size?: 'sm' | 'md';
}

export function Badge({
  children,
  className = '',
  variant = 'default',
  size = 'md',
  ...props
}: BadgeProps) {
  const sizeStyles = {
    sm: 'text-[11px] font-semibold px-2 py-0.5 gap-1',
    md: 'text-xs font-medium px-2.5 py-1 gap-1.5',
  };

  const variantStyles = {
    default:
      'bg-surface-container-high text-on-surface-variant border border-outline-variant/40',
    pending:
      'bg-amber-100 text-amber-900 border border-amber-200/80',
    'in-production':
      'bg-tertiary-fixed text-on-tertiary-fixed border border-tertiary/20',
    ready:
      'bg-secondary-container text-on-secondary-container border border-secondary/20',
    completed:
      'bg-primary-fixed text-on-primary-fixed border border-primary/20',
    paid:
      'bg-emerald-100 text-emerald-800 border border-emerald-200/80',
    unpaid:
      'bg-error-container text-on-error-container border border-error/20',
    gold:
      'bg-amber-100 text-amber-900 border border-amber-300 font-semibold',
    silver:
      'bg-slate-100 text-slate-800 border border-slate-300 font-semibold',
    bronze:
      'bg-orange-100 text-orange-900 border border-orange-200 font-semibold',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}

export function ProductionStatusBadge({ status }: { status: ProductionStatus }) {
  switch (status) {
    case 'PENDING':
      return <Badge variant="pending">Pending</Badge>;
    case 'IN_PRODUCTION':
      return <Badge variant="in-production">In Production</Badge>;
    case 'READY':
      return <Badge variant="ready">Ready for Pickup</Badge>;
    case 'COMPLETED':
      return <Badge variant="completed">Completed</Badge>;
    default:
      return <Badge>{status}</Badge>;
  }
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  switch (status) {
    case 'PAID':
      return <Badge variant="paid">Lunas</Badge>;
    case 'UNPAID':
      return <Badge variant="unpaid">Belum Dibayar</Badge>;
    case 'PARTIAL':
      return <Badge variant="pending">Sebagian</Badge>;
    default:
      return <Badge>{status}</Badge>;
  }
}

export function LoyaltyBadge({ tier }: { tier: LoyaltyTier }) {
  switch (tier) {
    case 'GOLD':
      return (
        <Badge variant="gold">
          <span className="material-symbols-outlined text-[13px]">workspace_premium</span>
          Gold
        </Badge>
      );
    case 'SILVER':
      return (
        <Badge variant="silver">
          <span className="material-symbols-outlined text-[13px]">workspace_premium</span>
          Silver
        </Badge>
      );
    case 'BRONZE':
      return (
        <Badge variant="bronze">
          <span className="material-symbols-outlined text-[13px]">workspace_premium</span>
          Bronze
        </Badge>
      );
    default:
      return <Badge>{tier}</Badge>;
  }
}
