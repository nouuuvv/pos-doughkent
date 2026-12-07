'use client';

import * as React from 'react';
import { Delete } from 'lucide-react';
import { PIN_LENGTH } from '@/lib/auth/pin';

export interface PinKeypadProps {
  value: string;
  onChange: (next: string) => void;
  onComplete?: (pin: string) => void;
  disabled?: boolean;
  shakeKey?: number;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'BACK'] as const;

export function PinKeypad({
  value,
  onChange,
  onComplete,
  disabled = false,
  shakeKey = 0,
}: PinKeypadProps) {
  const pushDigit = React.useCallback(
    (digit: string) => {
      if (disabled || value.length >= PIN_LENGTH) return;
      const next = value + digit;
      onChange(next);
      if (next.length === PIN_LENGTH) {
        onComplete?.(next);
      }
    },
    [disabled, value, onChange, onComplete]
  );

  const backspace = React.useCallback(() => {
    if (disabled || value.length === 0) return;
    onChange(value.slice(0, -1));
  }, [disabled, value, onChange]);

  React.useEffect(() => {
    if (disabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, pushDigit, backspace]);

  return (
    <div className="space-y-6 select-none">
      <div
        key={shakeKey}
        aria-label={`${value.length} dari ${PIN_LENGTH} digit`}
        className={`flex items-center justify-center gap-3 ${
          shakeKey > 0 ? 'animate-in fade-in duration-150 motion-reduce:animate-none' : ''
        }`}
      >
        {Array.from({ length: PIN_LENGTH }).map((_, i) => {
          const filled = i < value.length;
          return (
            <span
              key={i}
              className={`size-3.5 rounded-full border transition-colors motion-reduce:transition-none ${
                filled ? 'border-accent bg-accent' : 'border-line bg-surface'
              }`}
            />
          );
        })}
      </div>

      <div className="mx-auto grid max-w-[260px] grid-cols-3 gap-3">
        {KEYS.map((key) => {
          if (key === '') return <div key="spacer" aria-hidden="true" />;
          if (key === 'BACK') {
            return (
              <button
                key="back"
                type="button"
                disabled={disabled || value.length === 0}
                onClick={backspace}
                aria-label="Hapus digit"
                className="flex h-16 items-center justify-center rounded-lg border border-line bg-subtle text-ink transition-colors hover:bg-line/50 disabled:opacity-40 cursor-pointer touch-manipulation"
              >
                <Delete className="size-5" />
              </button>
            );
          }
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => pushDigit(key)}
              className="flex h-16 items-center justify-center rounded-lg border border-line bg-surface text-xl font-semibold text-ink tabular-nums transition-colors hover:bg-subtle active:bg-accent-soft disabled:opacity-40 cursor-pointer touch-manipulation"
            >
              {key}
            </button>
          );
        })}
      </div>
    </div>
  );
}
