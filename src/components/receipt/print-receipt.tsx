'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import type { Order } from '@/types';
import type { StoreSettings } from '@/types/settings';
import { useStoreSettings } from '@/context/store-settings-context';
import { getReceiptLogo } from '@/lib/receipt/bw-logo';
import { Receipt } from './receipt';

interface PrintJob {
  order: Order;
  store: StoreSettings | null;
  logoSrc?: string | null;
  portalEl: HTMLElement;
}

interface PrintReceiptContextValue {
  printReceipt: (order: Order, storeOverride?: StoreSettings | null) => void;
}

const PrintReceiptContext = React.createContext<PrintReceiptContextValue | null>(null);

function ensurePrintRoot(): HTMLElement {
  let el = document.getElementById('print-root');
  if (!el) {
    el = document.createElement('div');
    el.id = 'print-root';
    document.body.appendChild(el);
  }
  return el;
}

async function waitForPrintImages(root: HTMLElement, timeoutMs = 2000): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  if (imgs.length === 0) return;

  const decodeAll = Promise.all(
    imgs.map(async (img) => {
      if (img.complete && img.naturalWidth > 0) return;
      if (typeof img.decode === 'function') {
        await img.decode().catch(() => {});
      }
    })
  );

  await Promise.race([
    decodeAll,
    new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
  ]);
}

export function PrintReceiptProvider({ children }: { children: React.ReactNode }) {
  const defaultStore = useStoreSettings();
  const [job, setJob] = React.useState<PrintJob | null>(null);

  // Prewarm logo cache when store settings load
  React.useEffect(() => {
    const cfg = defaultStore?.receipt_config;
    if (cfg?.show_logo && defaultStore?.logo_url) {
      void getReceiptLogo(defaultStore.logo_url, cfg.paper_size ?? '80mm');
    }
  }, [defaultStore]);

  React.useEffect(() => {
    if (!job) return;
    let cancelled = false;
    const paperSize = job.store?.receipt_config?.paper_size ?? '80mm';
    const style = document.createElement('style');
    style.setAttribute('data-print-page-size', paperSize);
    style.textContent = `@page { size: ${paperSize} auto; margin: 0; }`;
    document.head.appendChild(style);

    const cleanup = () => {
      style.remove();
      setJob(null);
    };

    window.addEventListener('afterprint', cleanup, { once: true });
    const frame = requestAnimationFrame(() => {
      void waitForPrintImages(job.portalEl, 2000).then(() => {
        if (!cancelled) window.print();
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('afterprint', cleanup);
      style.remove();
    };
  }, [job]);

  const printReceipt = React.useCallback(
    (order: Order, storeOverride?: StoreSettings | null) => {
      if (typeof document === 'undefined') return;
      const store = storeOverride !== undefined ? storeOverride : defaultStore;
      const portalEl = ensurePrintRoot();
      const cfg = store?.receipt_config;
      const shouldLoadLogo = Boolean(cfg?.show_logo && store?.logo_url);

      if (!shouldLoadLogo || !store?.logo_url) {
        setJob({ order, store, logoSrc: null, portalEl });
        return;
      }

      const paperSize = cfg?.paper_size ?? '80mm';
      void Promise.race([
        getReceiptLogo(store.logo_url, paperSize),
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2000)),
      ])
        .catch(() => null)
        .then((logoSrc) => {
          setJob({ order, store, logoSrc, portalEl });
        });
    },
    [defaultStore]
  );

  return (
    <PrintReceiptContext.Provider value={{ printReceipt }}>
      {children}
      {job
        ? createPortal(
            <Receipt order={job.order} store={job.store} logoSrc={job.logoSrc} />,
            job.portalEl
          )
        : null}
    </PrintReceiptContext.Provider>
  );
}

export function usePrintReceipt(): PrintReceiptContextValue {
  const ctx = React.useContext(PrintReceiptContext);
  if (!ctx) throw new Error('usePrintReceipt must be used inside <PrintReceiptProvider>');
  return ctx;
}
