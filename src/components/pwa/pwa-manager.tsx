'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';
import { Download, RefreshCw, Share, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isIosSafariUserAgent } from '@/lib/pwa/sw-rules';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'pwa-install-hint-dismissed';

export function PwaManager() {
  const pathname = usePathname();
  const isPosRoute = pathname === '/pos' || pathname.startsWith('/pos/');
  const updateRequestedRef = React.useRef(false);
  const [waitingWorker, setWaitingWorker] = React.useState<ServiceWorker | null>(null);
  const [installPrompt, setInstallPrompt] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = React.useState(false);

  // 1. Register service worker ONLY in production
  React.useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    let refreshing = false;
    const onControllerChange = () => {
      if (!updateRequestedRef.current || refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (reg.waiting) setWaitingWorker(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              setWaitingWorker(worker);
            }
          });
        });
      })
      .catch(() => {
        // Ignore SW registration failure on unsupported browsers
      });

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  // 2. Android Chrome install prompt & iOS Safari "Add to Home Screen" hint
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    try {
      if (window.localStorage.getItem(DISMISS_KEY) === '1') return;
    } catch {
      // ignore
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    const isIosSafari = isIosSafariUserAgent(
      window.navigator.userAgent,
      window.navigator.maxTouchPoints ?? 0
    );
    const rafId = isIosSafari ? window.requestAnimationFrame(() => setShowIosHint(true)) : null;

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const dismissInstall = () => {
    setInstallPrompt(null);
    setShowIosHint(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  };

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  const handleRefreshUpdate = () => {
    if (!waitingWorker) return;
    updateRequestedRef.current = true;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  };

  return (
    <>
      {waitingWorker && (
        <div
          role="status"
          className={`fixed left-4 right-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-lg ${
            isPosRoute
              ? 'top-[calc(env(safe-area-inset-top)+0.75rem)]'
              : 'bottom-[calc(var(--bottom-nav-h,0px)+env(safe-area-inset-bottom)+1rem)]'
          }`}
        >
          <p className="text-xs font-medium text-ink">Versi baru tersedia, muat ulang.</p>
          <Button
            type="button"
            variant="primary"
            size="sm"
            icon={<RefreshCw className="size-3.5" />}
            onClick={handleRefreshUpdate}
          >
            Muat ulang
          </Button>
        </div>
      )}

      {!isPosRoute && !waitingWorker && installPrompt && (
        <div className="fixed bottom-[calc(var(--bottom-nav-h,0px)+env(safe-area-inset-bottom)+1rem)] left-4 right-4 z-40 mx-auto flex max-w-md items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-md">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink">Pasang Puri Donuts POS</p>
            <p className="text-[11px] text-ink-muted">Akses lebih cepat langsung dari layar utama.</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              variant="primary"
              size="sm"
              icon={<Download className="size-3.5" />}
              onClick={() => void handleInstallClick()}
            >
              Pasang
            </Button>
            <button
              type="button"
              onClick={dismissInstall}
              aria-label="Tutup"
              className="flex size-8 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

      {!isPosRoute && !waitingWorker && !installPrompt && showIosHint && (
        <div className="fixed bottom-[calc(var(--bottom-nav-h,0px)+env(safe-area-inset-bottom)+1rem)] left-4 right-4 z-40 mx-auto flex max-w-md items-start justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-md">
          <p className="flex items-center gap-2 text-xs text-ink-muted">
            <Share className="size-4 shrink-0 text-accent" />
            <span>
              Untuk memasang di iPhone/iPad: ketuk <strong>Bagikan</strong> lalu pilih{' '}
              <strong>Tambah ke Layar Utama</strong>.
            </span>
          </p>
          <button
            type="button"
            onClick={dismissInstall}
            aria-label="Tutup"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </>
  );
}
