'use client';

import * as React from 'react';

export type SaveMorphState = 'idle' | 'loading' | 'success' | 'error';

/**
 * Tracks a save button's idle -> loading -> success ("Tersimpan") / error morph
 * in place, returning to idle after ~1.5s.
 */
export function useSaveMorph(isSubmitting: boolean, hasError = false): SaveMorphState {
  const prevSubmitting = React.useRef(isSubmitting);
  const [settled, setSettled] = React.useState<'idle' | 'success' | 'error'>('idle');

  React.useEffect(() => {
    if (prevSubmitting.current && !isSubmitting) {
      setSettled(hasError ? 'error' : 'success');
      const timer = window.setTimeout(() => setSettled('idle'), 1500);
      prevSubmitting.current = isSubmitting;
      return () => window.clearTimeout(timer);
    }
    prevSubmitting.current = isSubmitting;
  }, [isSubmitting, hasError]);

  if (isSubmitting) return 'loading';
  return settled;
}

/**
 * Tracks a copy button's "Salin" -> "Tersalin" morph for ~1.5s.
 */
export function useCopyMorph() {
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const timerRef = React.useRef<number | null>(null);

  const copy = React.useCallback((text: string, key = 'default') => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopiedKey(null), 1500);
  }, []);

  React.useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  return { copiedKey, copy };
}
