'use client';

import * as React from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
}

export interface SegmentedProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** `pill` = boxed segmented control, `tabs` = underline tabs. */
  variant?: 'pill' | 'tabs';
  size?: 'md' | 'lg';
  className?: string;
  'aria-label'?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  variant = 'pill',
  size = 'md',
  className = '',
  ...aria
}: SegmentedProps<T>) {
  const height = size === 'lg' ? 'h-11' : 'h-10';
  const container =
    variant === 'pill'
      ? 'inline-flex gap-1 rounded-lg border border-line bg-subtle p-1'
      : 'flex gap-4 border-b border-line overflow-x-auto hide-scrollbar';

  return (
    <div role="tablist" className={`${container} ${className}`} {...aria}>
      {options.map((option) => {
        const active = option.value === value;
        const look =
          variant === 'pill'
            ? `rounded-md px-3 ${active ? 'bg-surface text-ink' : 'text-ink-muted hover:text-ink'}`
            : `-mb-px border-b-2 px-1 ${active ? 'border-accent text-ink' : 'border-transparent text-ink-muted hover:text-ink'}`;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={`${variant === 'pill' ? 'h-full min-h-8' : height} whitespace-nowrap text-sm font-medium transition-colors ${look}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
