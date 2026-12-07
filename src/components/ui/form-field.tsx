import * as React from 'react';
import { AlertCircle } from 'lucide-react';

export interface FormFieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  charCount?: { current: number; max: number };
  children: React.ReactNode;
}

export function FormField({ id, label, error, hint, charCount, children }: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-medium text-ink">
          {label}
        </label>
        {charCount && (
          <span
            className={`text-xs tabular-nums ${
              charCount.current > charCount.max ? 'font-medium text-danger' : 'text-ink-faint'
            }`}
          >
            {charCount.current}/{charCount.max}
          </span>
        )}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-center gap-1 text-xs font-medium text-danger">
          <AlertCircle className="size-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
