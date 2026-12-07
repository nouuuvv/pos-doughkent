'use client';

import * as React from 'react';
import { Sidebar } from './sidebar';
import { TopBar } from './top-bar';
import { MobileTabBar } from './mobile-tab-bar';

export interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="flex h-dvh overflow-hidden bg-bg text-ink">
      <div className="hidden shrink-0 md:flex">
        <Sidebar />
      </div>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar />
        <main className="flex-1 overflow-y-auto p-4 pb-[calc(var(--bottom-nav-h,0px)+env(safe-area-inset-bottom)+1rem)] md:p-6 md:pb-6">
          <div className="mx-auto max-w-[1440px] space-y-6">{children}</div>
        </main>
      </div>

      <MobileTabBar />
    </div>
  );
}
