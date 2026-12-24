export type HapticPattern = 'tap' | 'success' | 'error';

export const HAPTIC_STORAGE_KEY = 'haptics_enabled';

export const HAPTIC_PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 10,
  success: [12, 40, 12],
  error: [30, 60, 30],
};

export function isHapticsEnabled(storage?: Pick<Storage, 'getItem'> | null): boolean {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return true;
    const raw = store.getItem(HAPTIC_STORAGE_KEY);
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(
  enabled: boolean,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    store?.setItem(HAPTIC_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export interface HapticEnv {
  vibrate?: (pattern: number | number[]) => boolean;
  prefersReducedMotion?: boolean;
  storage?: Pick<Storage, 'getItem'> | null;
}

export function triggerHaptic(pattern: HapticPattern, env?: HapticEnv): boolean {
  const prefersReduced =
    env?.prefersReducedMotion ??
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  if (prefersReduced) return false;
  if (!isHapticsEnabled(env?.storage)) return false;

  const vibrateFn =
    env?.vibrate ??
    (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
      ? navigator.vibrate.bind(navigator)
      : undefined);

  if (!vibrateFn) return false;

  try {
    return Boolean(vibrateFn(HAPTIC_PATTERNS[pattern]));
  } catch {
    return false;
  }
}
