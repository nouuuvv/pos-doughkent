'use client';

import * as React from 'react';

export interface RollingNumberProps {
  value: string;
  className?: string;
}

/**
 * Animates formatted numeric strings (e.g. "Rp 120.000", "42") digit-by-digit
 * using transform + opacity only, with tabular-nums to prevent layout shift.
 */
export function RollingNumber({ value, className = '' }: RollingNumberProps) {
  return (
    <span className={`inline-flex items-baseline tabular-nums ${className}`} aria-label={value}>
      {value.split('').map((char, idx) => {
        const isDigit = char >= '0' && char <= '9';
        if (!isDigit) {
          return (
            <span key={`sep-${idx}`} aria-hidden="true">
              {char === ' ' ? '\u00A0' : char}
            </span>
          );
        }
        return (
          <span
            key={`d-${idx}-${char}`}
            aria-hidden="true"
            className="inline-block animate-[motion-stagger-in_140ms_ease-out_forwards] motion-reduce:animate-none"
          >
            {char}
          </span>
        );
      })}
    </span>
  );
}
