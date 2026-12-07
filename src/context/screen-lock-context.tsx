'use client';

import * as React from 'react';
import { lockScreenAction } from '@/app/actions/screen-lock';
import { createIdleTimer } from '@/lib/auth/idle-timer';
import { useStoreSettings } from '@/context/store-settings-context';
import { LockScreen } from '@/components/auth/lock-screen';

const CHANNEL_NAME = 'pos-screen-lock';

interface ScreenLockContextValue {
  isLocked: boolean;
  hasPin: boolean;
  lockNow: () => Promise<void>;
  setIdlePaused: (paused: boolean) => void;
}

const ScreenLockContext = React.createContext<ScreenLockContextValue | null>(null);

export function ScreenLockProvider({
  initialLocked,
  hasPin,
  children,
}: {
  initialLocked: boolean;
  hasPin: boolean;
  children: React.ReactNode;
}) {
  const store = useStoreSettings();
  const autoLockMinutes = store?.auto_lock_minutes ?? 10;
  const [isLocked, setIsLocked] = React.useState(initialLocked && hasPin);
  const [idlePaused, setIdlePaused] = React.useState(false);
  const channelRef = React.useRef<BroadcastChannel | null>(null);

  React.useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = ch;
    ch.onmessage = (e: MessageEvent<{ type?: string }>) => {
      if (e.data?.type === 'lock' && hasPin) setIsLocked(true);
      if (e.data?.type === 'unlock') setIsLocked(false);
    };
    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, [hasPin]);

  const lockNow = React.useCallback(async () => {
    if (!hasPin) return;
    setIsLocked(true);
    channelRef.current?.postMessage({ type: 'lock' });
    try {
      await lockScreenAction();
    } catch {
      // Non-fatal: client lock overlay is already active even if server/network timed out.
    }
  }, [hasPin]);

  React.useEffect(() => {
    if (!hasPin || isLocked || autoLockMinutes <= 0) return;
    const timer = createIdleTimer({
      timeoutMs: autoLockMinutes * 60_000,
      onTimeout: () => {
        void lockNow();
      },
    });
    timer.setPaused(idlePaused);
    timer.start();

    const onActivity = () => timer.activity();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') timer.activity();
    };
    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const;
    events.forEach((ev) => window.addEventListener(ev, onActivity, { passive: true }));
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      timer.stop();
      events.forEach((ev) => window.removeEventListener(ev, onActivity));
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [hasPin, isLocked, autoLockMinutes, idlePaused, lockNow]);

  const handleUnlocked = React.useCallback(() => {
    setIsLocked(false);
    channelRef.current?.postMessage({ type: 'unlock' });
  }, []);

  const value = React.useMemo<ScreenLockContextValue>(
    () => ({ isLocked, hasPin, lockNow, setIdlePaused }),
    [isLocked, hasPin, lockNow]
  );

  return (
    <ScreenLockContext.Provider value={value}>
      {isLocked ? <LockScreen onUnlocked={handleUnlocked} /> : children}
    </ScreenLockContext.Provider>
  );
}

export function useScreenLock(): ScreenLockContextValue {
  const ctx = React.useContext(ScreenLockContext);
  if (!ctx) {
    return {
      isLocked: false,
      hasPin: false,
      lockNow: async () => {},
      setIdlePaused: () => {},
    };
  }
  return ctx;
}
