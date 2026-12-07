'use client';

import * as React from 'react';
import { Share } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { isIosSafariUserAgent } from '@/lib/pwa/sw-rules';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'pwa-install-hint-dismissed';

interface PwaInstallContextValue {
  /** True when Android/desktop Chrome captured beforeinstallprompt and app is not standalone. */
  canPromptInstall: boolean;
  /** True when on iOS/iPadOS Safari and not standalone. */
  isIosSafari: boolean;
  /** True when either native prompt or iOS Safari guide can be shown. */
  canInstall: boolean;
  isStandalone: boolean;
  bannerDismissed: boolean;
  triggerInstall: () => Promise<void>;
  dismissBanner: () => void;
}

const PwaInstallContext = React.createContext<PwaInstallContextValue | null>(null);

export function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const [installPrompt, setInstallPrompt] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = React.useState(false);
  const [isIosSafari, setIsIosSafari] = React.useState(false);
  const [bannerDismissed, setBannerDismissed] = React.useState(false);
  const [guideMode, setGuideMode] = React.useState<'ios' | 'browser' | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      // ignore storage errors
    }

    const ios =
      !standalone &&
      isIosSafariUserAgent(window.navigator.userAgent, window.navigator.maxTouchPoints ?? 0);

    const rafId = window.requestAnimationFrame(() => {
      setIsStandalone(standalone);
      setBannerDismissed(dismissed);
      setIsIosSafari(ios);
    });

    const onBeforeInstall = (e: Event) => {
      if (standalone) return;
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const dismissBanner = React.useCallback(() => {
    setBannerDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const triggerInstall = React.useCallback(async () => {
    if (isStandalone) return;
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallPrompt(null);
      }
      return;
    }
    if (isIosSafari) {
      setGuideMode('ios');
      return;
    }
    setGuideMode('browser');
  }, [installPrompt, isIosSafari, isStandalone]);

  const canPromptInstall = !isStandalone && Boolean(installPrompt);
  // Always visible when not running in standalone mode
  const canInstall = !isStandalone;

  const value = React.useMemo<PwaInstallContextValue>(
    () => ({
      canPromptInstall,
      isIosSafari,
      canInstall,
      isStandalone,
      bannerDismissed,
      triggerInstall,
      dismissBanner,
    }),
    [canPromptInstall, isIosSafari, canInstall, isStandalone, bannerDismissed, triggerInstall, dismissBanner]
  );

  return (
    <PwaInstallContext.Provider value={value}>
      {children}

      <Dialog
        open={guideMode !== null}
        onClose={() => setGuideMode(null)}
        title="Pasang Puri Donuts POS"
        size="sm"
        footer={
          <Button variant="primary" onClick={() => setGuideMode(null)}>
            Mengerti
          </Button>
        }
      >
        <div className="space-y-3 text-sm text-ink-muted">
          {guideMode === 'ios' ? (
            <p className="flex items-start gap-2.5">
              <Share className="mt-0.5 size-4 shrink-0 text-accent" />
              <span>
                Di Safari iPhone/iPad, ketuk tombol <strong>Bagikan</strong> di bilah browser, lalu
                pilih <strong>Tambah ke Layar Utama</strong>.
              </span>
            </p>
          ) : (
            <p>
              Buka <strong>Menu browser (⋮)</strong> lalu pilih{' '}
              <strong>Instal aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong>.
            </p>
          )}
          <p className="text-xs">
            Setelah dipasang, Puri Donuts POS akan terbuka layar penuh langsung ke halaman Kasir.
          </p>
        </div>
      </Dialog>
    </PwaInstallContext.Provider>
  );
}

export function usePwaInstall(): PwaInstallContextValue {
  const ctx = React.useContext(PwaInstallContext);
  if (!ctx) {
    return {
      canPromptInstall: false,
      isIosSafari: false,
      canInstall: false,
      isStandalone: false,
      bannerDismissed: true,
      triggerInstall: async () => {},
      dismissBanner: () => {},
    };
  }
  return ctx;
}
