'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Toaster, toast } from 'sonner';
import { triggerHaptic } from '@/lib/haptics';

export interface NotifyAction {
  label: string;
  onClick: () => void;
}

const DURATIONS = {
  success: 2500,
  info: 3500,
  warning: 5000,
  error: 6000,
} as const;

const OFFLINE_TOAST_ID = 'global-offline-warning';

export const notify = {
  success(message: string) {
    triggerHaptic('success');
    return toast.success(message, { id: message, duration: DURATIONS.success });
  },
  error(message: string) {
    triggerHaptic('error');
    return toast.error(message, { id: message, duration: DURATIONS.error });
  },
  warning(message: string, opts?: { id?: string; duration?: number }) {
    return toast.warning(message, {
      id: opts?.id ?? message,
      duration: opts?.duration ?? DURATIONS.warning,
    });
  },
  info(message: string, opts?: { action?: NotifyAction }) {
    return toast.info(message, {
      id: message,
      duration: DURATIONS.info,
      action: opts?.action,
    });
  },
  promise<T>(
    promise: Promise<T>,
    messages: { loading: string; success: string; error: string }
  ) {
    return toast.promise(promise, messages);
  },
  dismiss(id?: string | number) {
    toast.dismiss(id);
  },
};

function DeniedParamWatcher() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  React.useEffect(() => {
    const denied = searchParams.get('denied');
    if (!denied) return;
    notify.error('Anda tidak memiliki akses ke menu itu.');
    const next = new URLSearchParams(searchParams.toString());
    next.delete('denied');
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }, [searchParams, pathname, router]);

  return null;
}

export function AppToaster() {
  const pathname = usePathname();
  const [isMobile, setIsMobile] = React.useState(false);

  React.useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  React.useEffect(() => {
    const onOffline = () => {
      notify.warning('Koneksi terputus. Transaksi baru tidak dapat diproses.', {
        id: OFFLINE_TOAST_ID,
        duration: Infinity,
      });
    };
    const onOnline = () => {
      notify.dismiss(OFFLINE_TOAST_ID);
      notify.success('Koneksi kembali tersambung.');
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const { resolvedTheme } = useTheme();
  const position = pathname?.startsWith('/pos') || isMobile ? 'top-center' : 'bottom-right';

  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      React.Suspense,
      { fallback: null },
      React.createElement(DeniedParamWatcher)
    ),
    React.createElement(Toaster, {
      position,
      theme: resolvedTheme === 'dark' ? 'dark' : 'light',
      visibleToasts: 2,
      closeButton: true,
      richColors: false,
      toastOptions: {
        classNames: {
          toast:
            'bg-surface border border-line text-ink rounded-lg text-sm shadow-lg motion-reduce:transition-none',
          success: '[&_[data-icon]]:text-success',
          error: '[&_[data-icon]]:text-danger',
          warning: '[&_[data-icon]]:text-warning',
          info: '[&_[data-icon]]:text-accent',
          actionButton: 'bg-accent text-on-accent rounded-md px-2.5 py-1 text-xs font-medium',
          closeButton: 'bg-surface border-line text-ink-muted hover:text-ink',
        },
      },
    })
  );
}
