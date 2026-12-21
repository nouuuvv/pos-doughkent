'use client';

import * as React from 'react';
import { notify } from '@/lib/notify';
import { isStaleServerActionError } from '@/lib/stale-action';

const STALE_TOAST_MESSAGE = 'Aplikasi baru saja diperbarui. Muat ulang untuk melanjutkan.';
const VERSION_POLL_MS = 5 * 60 * 1000;

function showStaleReloadToast() {
  notify.info(STALE_TOAST_MESSAGE, {
    action: {
      label: 'Muat ulang',
      onClick: () => window.location.reload(),
    },
  });
}

class StaleActionErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { isStale: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { isStale: false };
  }

  static getDerivedStateFromError(error: unknown) {
    if (isStaleServerActionError(error)) {
      return { isStale: true };
    }
    throw error;
  }

  componentDidCatch(error: unknown) {
    if (isStaleServerActionError(error)) {
      showStaleReloadToast();
    }
  }

  render() {
    if (this.state.isStale) {
      return (
        <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-sm font-medium text-ink">{STALE_TOAST_MESSAGE}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent hover:bg-accent-hover cursor-pointer"
          >
            Muat ulang
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function StaleActionGuard({ children }: { children: React.ReactNode }) {
  const initialBuildIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (isStaleServerActionError(event.reason)) {
        event.preventDefault();
        showStaleReloadToast();
      }
    };

    const onError = (event: ErrorEvent) => {
      if (isStaleServerActionError(event.error ?? event.message)) {
        event.preventDefault();
        showStaleReloadToast();
      }
    };

    const checkVersion = async () => {
      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { buildId?: string };
        if (!data.buildId) return;
        if (initialBuildIdRef.current === null) {
          initialBuildIdRef.current = data.buildId;
        } else if (initialBuildIdRef.current !== data.buildId) {
          showStaleReloadToast();
        }
      } catch {
        // Ignore network/offline errors during background version checks
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkVersion();
      }
    };

    window.addEventListener('unhandledrejection', onUnhandledRejection);
    window.addEventListener('error', onError);
    document.addEventListener('visibilitychange', onVisibilityChange);
    void checkVersion();
    const interval = window.setInterval(() => void checkVersion(), VERSION_POLL_MS);

    return () => {
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      window.removeEventListener('error', onError);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(interval);
    };
  }, []);

  return <StaleActionErrorBoundary>{children}</StaleActionErrorBoundary>;
}
