'use client';

import * as React from 'react';
import { Bell, Check, X } from 'lucide-react';
import { usePinReset } from '@/context/pin-reset-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { formatRoleLabel } from '@/lib/auth/roles';

function formatRelativeTime(iso: string): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr} jam lalu`;
}

export function PinResetBell() {
  const {
    canResetPin,
    requests,
    inboxOpen,
    setInboxOpen,
    actingId,
    requestApprove,
    dismiss,
  } = usePinReset();
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!inboxOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setInboxOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInboxOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [inboxOpen, setInboxOpen]);

  if (!canResetPin) return null;

  const listContent =
    requests.length === 0 ? (
      <p className="py-4 text-center text-sm text-ink-muted">Tidak ada permintaan</p>
    ) : (
      <ul className="divide-y divide-line">
        {requests.map((item) => (
          <li key={item.id} className="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{item.fullName}</p>
                <p className="text-xs text-ink-muted">{formatRelativeTime(item.requestedAt)}</p>
              </div>
              <Badge>{formatRoleLabel(item.role)}</Badge>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="primary"
                icon={<Check className="size-3.5" />}
                disabled={actingId === item.id}
                onClick={() => {
                  setInboxOpen(false);
                  requestApprove(item);
                }}
              >
                Setujui
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={<X className="size-3.5" />}
                isLoading={actingId === item.id}
                onClick={() => void dismiss(item)}
              >
                Abaikan
              </Button>
            </div>
          </li>
        ))}
      </ul>
    );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setInboxOpen(!inboxOpen)}
        aria-label="Permintaan Reset PIN"
        title="Permintaan Reset PIN"
        className={`relative flex size-10 items-center justify-center rounded-lg transition-colors hover:bg-subtle cursor-pointer ${
          requests.length > 0 ? 'text-ink' : 'text-ink-muted hover:text-ink'
        }`}
      >
        <Bell className="size-4" />
        {requests.length > 0 && (
          <span className="absolute top-1.5 right-1.5 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-4 text-white tabular-nums">
            {requests.length}
          </span>
        )}
      </button>

      {inboxOpen && (
        <div
          role="dialog"
          aria-label="Permintaan Reset PIN"
          className="hidden md:block absolute right-0 top-12 z-50 w-80 rounded-lg border border-line bg-surface p-4 shadow-lg"
        >
          <p className="mb-3 text-sm font-semibold text-ink">Permintaan Reset PIN</p>
          {listContent}
        </div>
      )}

      <div className="md:hidden">
        <Dialog
          open={inboxOpen}
          onClose={() => setInboxOpen(false)}
          title="Permintaan Reset PIN"
          size="sm"
        >
          {listContent}
        </Dialog>
      </div>
    </div>
  );
}
