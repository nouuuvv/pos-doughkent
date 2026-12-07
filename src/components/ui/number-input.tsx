'use client';

import * as React from 'react';
import { parseNumberInput } from '@/lib/ui/numeric-input';

export interface NumberInputProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  allowDecimals?: boolean;
  suffix?: string;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

export function NumberInput({
  value,
  onChange,
  min = 0,
  max,
  allowDecimals = false,
  suffix,
  id,
  placeholder = '0',
  disabled = false,
  className = '',
  'aria-label': ariaLabel,
}: NumberInputProps) {
  const [text, setText] = React.useState<string | null>(null);
  const display = text !== null ? text : String(value);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === '') {
      setText('');
      onChange(min);
      return;
    }
    const parsed = parseNumberInput(raw, { allowDecimals, min, max });
    if (parsed !== null) {
      setText(null);
      onChange(parsed);
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    e.currentTarget.select();
  };

  const handleBlur = () => {
    setText(null);
  };

  return (
    <div className={`relative flex items-center ${className}`}>
      <input
        id={id}
        type="text"
        inputMode={allowDecimals ? 'decimal' : 'numeric'}
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={display}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={`h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm tabular-nums text-ink focus:border-accent focus:outline-none disabled:bg-subtle disabled:text-ink-muted ${
          suffix ? 'pr-10' : ''
        }`}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-3 text-sm text-ink-muted">
          {suffix}
        </span>
      )}
    </div>
  );
}
