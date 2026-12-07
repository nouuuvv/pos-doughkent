'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Segmented } from '@/components/ui/segmented';
import { useNotifications } from '@/context/notifications-context';
import { useDismissibleLayer } from '@/lib/hooks/use-dismissible-layer';
import { Z_LAYERS } from '@/lib/ui/layers';
import { NotificationList } from './notification-list';

type Tab = 'all' | 'unread';

const TAB_OPTIONS: readonly { value: Tab; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'unread', label: 'Belum dibaca' },
];

export function NotificationBell() {
  const { items, unreadCount, panelOpen, setPanelOpen, markAllRead } = useNotifications();
  const [tab, setTab] = React.useState<Tab>('all');
  const [isMobile, setIsMobile] = React.useState(false);
  const [pos, setPos] = React.useState<{ top: number; right: number }>({ top: 56, right: 16 });

  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  React.useEffect(() => {
    if (!panelOpen || isMobile) return;
    const updatePos = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      setPos({
        top: Math.round(rect.bottom + 8),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      });
    };
    updatePos();
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [panelOpen, isMobile]);

  const closePanel = React.useCallback(() => setPanelOpen(false), [setPanelOpen]);

  useDismissibleLayer({
    open: panelOpen && !isMobile,
    onClose: closePanel,
    triggerRef,
    panelRef,
  });

  const filtered = React.useMemo(
    () => (tab === 'unread' ? items.filter((i) => !i.read_at) : items),
    [items, tab]
  );

  const badgeText = unreadCount > 9 ? '9+' : String(unreadCount);

  const panelBody = (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Segmented
          options={TAB_OPTIONS}
          value={tab}
          onChange={setTab}
          aria-label="Filter notifikasi"
        />
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="text-xs font-medium text-accent hover:underline cursor-pointer"
          >
            Tandai semua dibaca
          </button>
        )}
      </div>

      <div className="max-h-96 overflow-y-auto pr-1">
        <NotificationList items={filtered} onNavigate={closePanel} />
      </div>

      <div className="border-t border-line pt-2 text-center">
        <Link
          href="/notifications"
          onClick={closePanel}
          className="inline-block py-1 text-xs font-medium text-accent hover:underline"
        >
          Lihat semua
        </Link>
      </div>
    </div>
  );

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setPanelOpen(!panelOpen)}
        aria-expanded={panelOpen}
        aria-haspopup="dialog"
        aria-label={`Notifikasi, ${unreadCount} belum dibaca`}
        title="Notifikasi"
        className={`relative flex size-10 items-center justify-center rounded-lg transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 motion-reduce:transition-none cursor-pointer ${
          unreadCount > 0 ? 'text-ink' : 'text-ink-muted hover:text-ink'
        }`}
      >
        <Bell className="size-4" />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-4 text-white tabular-nums">
            {badgeText}
          </span>
        )}
      </button>

      {panelOpen && !isMobile && typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Notifikasi"
            style={{ top: pos.top, right: pos.right }}
            className={`fixed ${Z_LAYERS.popover} w-[400px] rounded-xl border border-line bg-surface p-5 shadow-lg ring-1 ring-black/5 transition-all duration-150 motion-reduce:transition-none`}
          >
            <p className="mb-3 text-base font-semibold text-ink">Notifikasi</p>
            {panelBody}
          </div>,
          document.body
        )}

      {isMobile && (
        <Dialog
          open={panelOpen}
          onClose={closePanel}
          title="Notifikasi"
          size="sm"
        >
          {panelBody}
        </Dialog>
      )}
    </div>
  );
}
