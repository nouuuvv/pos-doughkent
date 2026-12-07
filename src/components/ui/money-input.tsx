'use client';

import * as React from 'react';
import { formatMoneyDisplay, parseMoneyInput } from '@/lib/ui/numeric-input';

export interface MoneyInputProps {
  value: number;
  onChange: (value: number) => void;
  max?: number;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

export function MoneyInput({
  value,
  onChange,
  max,
  id,
  placeholder = '0',
  disabled = false,
  className = '',
  'aria-label': ariaLabel,
}: MoneyInputProps) {
  const [isEmpty, setIsEmpty] = React.useState(false);

  const display = isEmpty ? '' : formatMoneyDisplay(value);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const parsed = parseMoneyInput(e.target.value, max);
    if (parsed === null) {
      setIsEmpty(true);
      onChange(0);
    } else {
      setIsEmpty(false);
      onChange(parsed);
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    e.currentTarget.select();
  };

  const handleBlur = () => {
    if (isEmpty) {
      setIsEmpty(false);
      onChange(0);
    }
  };

  return (
    <div className={`relative flex items-center ${className}`}>
      <span className="pointer-events-none absolute left-3 text-sm font-medium text-ink-muted">
        Rp
      </span>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={display}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className="h-11 w-full rounded-lg border border-line bg-surface pl-10 pr-3 text-sm tabular-nums text-ink focus:border-accent focus:outline-none disabled:bg-subtle disabled:text-ink-muted"
      />
    </div>
  );
}
