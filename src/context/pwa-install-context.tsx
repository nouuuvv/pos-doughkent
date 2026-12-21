'use client';

import * as React from 'react';
import { Copy, Share } from 'lucide-react';
import { detectIosInstallEnvironment } from '@/lib/pwa/ios-detect';
import { notify } from '@/lib/notify';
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
          {guideMode === 'ios' ? (() => {
            const env =
              typeof navigator !== 'undefined'
                ? detectIosInstallEnvironment(navigator.userAgent, navigator.maxTouchPoints)
                : { isIos: true, isIpad: false, isIphone: true, isInAppOrNonSafari: false, device: 'iphone' as const };

            if (env.isInAppOrNonSafari) {
              return (
                <div className="space-y-3">
                  <p className="text-ink">Buka halaman ini di Safari terlebih dahulu.</p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    icon={<Copy className="size-3.5" />}
                    onClick={() => {
                      void navigator.clipboard.writeText(window.location.href);
                      notify.success('Tautan disalin.');
                    }}
                  >
                    Salin tautan
                  </Button>
                </div>
              );
            }

            return (
              <ol className="list-decimal space-y-2.5 pl-4 text-ink">
                <li>Buka halaman ini di Safari.</li>
                <li>
                  <span>
                    Ketuk ikon Bagikan{' '}
                    <Share
                      aria-hidden="true"
                      className="inline size-4 align-text-bottom text-ink-muted"
                    />
                  </span>
                  <span className="mt-0.5 block text-xs text-ink-muted">
                    {env.isIpad
                      ? 'Pojok kanan atas dekat kolom alamat.'
                      : 'Bar bawah Safari (atau tombol ... lalu Bagikan).'}
                  </span>
                </li>
                <li>Pilih Tambah ke Layar Utama, lalu Tambah.</li>
              </ol>
            );
          })() : (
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
