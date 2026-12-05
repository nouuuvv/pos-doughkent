import * as React from 'react';
import { formatRupiah } from '@/lib/transaction-calculations';

export interface MoneyProps extends React.HTMLAttributes<HTMLSpanElement> {
  value: number;
}

export function Money({ value, className = '', ...props }: MoneyProps) {
  return (
    <span className={`tabular-nums ${className}`} {...props}>
      {formatRupiah(value)}
    </span>
  );
}
