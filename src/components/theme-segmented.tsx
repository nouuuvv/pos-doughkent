'use client';

import * as React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';

type ThemeChoice = 'light' | 'dark' | 'system';

const emptySubscribe = () => () => {};

const THEME_OPTIONS: {
  value: ThemeChoice;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: 'light', label: 'Terang', Icon: Sun },
  { value: 'dark', label: 'Gelap', Icon: Moon },
  { value: 'system', label: 'Sistem', Icon: Monitor },
];

export function ThemeSegmented() {
  const { theme, setTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const current: ThemeChoice =
    mounted && (theme === 'light' || theme === 'dark' || theme === 'system')
      ? theme
      : 'light';

  return (
    <div className="w-full space-y-1.5">
      <span className="block text-xs font-medium text-ink-muted">Tema</span>
      <div
        role="radiogroup"
        aria-label="Pilih tema"
        className="grid w-full grid-cols-3 gap-0.5 rounded-lg border border-line bg-subtle p-0.5"
      >
        {THEME_OPTIONS.map(({ value, label, Icon }) => {
          const active = current === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={label}
              title={label}
              onClick={() => setTheme(value)}
              className={`flex h-8 min-w-0 items-center justify-center gap-1 rounded-md px-1.5 text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                active
                  ? 'bg-surface text-ink shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="size-3.5 shrink-0" />
              <span className="truncate max-[340px]:sr-only">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
