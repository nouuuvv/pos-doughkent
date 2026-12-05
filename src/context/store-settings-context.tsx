'use client';

import * as React from 'react';
import type { StoreSettings } from '@/types/settings';

const StoreSettingsContext = React.createContext<StoreSettings | null>(null);

export function StoreSettingsProvider({
  initialSettings,
  children,
}: {
  initialSettings: StoreSettings | null;
  children: React.ReactNode;
}) {
  return (
    <StoreSettingsContext.Provider value={initialSettings}>
      {children}
    </StoreSettingsContext.Provider>
  );
}

export function useStoreSettings(): StoreSettings | null {
  return React.useContext(StoreSettingsContext);
}
