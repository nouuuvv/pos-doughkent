'use client';

import * as React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';

const emptySubscribe = () => () => {};

export function ThemeToggleButton() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!mounted) {
    return <span aria-hidden="true" className="inline-block size-10 shrink-0" />;
  }

  const isDark = resolvedTheme === 'dark';
  const label = isDark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap';

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={label}
      title={label}
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle hover:text-ink transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      {isDark ? (
        <Sun className="size-[18px] transition-transform duration-150 motion-reduce:transition-none" />
      ) : (
        <Moon className="size-[18px] transition-transform duration-150 motion-reduce:transition-none" />
      )}
    </button>
  );
}
