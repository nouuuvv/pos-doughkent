'use client';

import * as React from 'react';
import { Minus, Plus } from 'lucide-react';

export interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  className?: string;
}

const stepButton =
  'flex size-11 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:bg-subtle disabled:opacity-40 disabled:pointer-events-none cursor-pointer touch-manipulation';

export function Stepper({ value, onChange, min = 0, max = Infinity, className = '' }: StepperProps) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(String(value));
  const inputRef = React.useRef<HTMLInputElement>(null);

  const commit = () => {
    setEditing(false);
    const parsed = parseInt(draft.replace(/[^0-9]/g, ''), 10);
    if (isNaN(parsed)) return;
    const clamped = Math.min(max, Math.max(min, parsed));
    if (clamped !== value) onChange(clamped);
  };

  const startEdit = () => {
    setDraft(String(value));
    setEditing(true);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  };

  return (
    <div className={`inline-flex items-center gap-1.5 ${className}`}>
      <button
        type="button"
        aria-label="Kurangi"
        className={stepButton}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        <Minus className="size-4" />
      </button>

      {editing ? (
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          aria-label="Jumlah"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              setEditing(false);
            }
          }}
          className="h-11 w-12 rounded-lg border border-accent bg-surface text-center text-base font-semibold text-ink tabular-nums outline-none focus:ring-2 focus:ring-accent/20"
        />
      ) : (
        <button
          type="button"
          onClick={startEdit}
          aria-label={`Ubah jumlah (${value})`}
          className="flex h-11 min-w-10 items-center justify-center rounded-lg px-2 text-base font-semibold text-ink tabular-nums hover:bg-subtle cursor-pointer touch-manipulation"
        >
          {value}
        </button>
      )}

      <button
        type="button"
        aria-label="Tambah"
        className={stepButton}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
