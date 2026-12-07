'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Info,
  Unlock,
  X,
} from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useNotifications } from '@/context/notifications-context';
import { usePinReset } from '@/context/pin-reset-context';
import { useVoidReview } from '@/context/void-review-context';
import type { NotificationItem } from '@/app/actions/notifications';

function formatRelativeTime(iso: string): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} hari lalu`;
}

function getDateGroup(iso: string): 'Hari ini' | 'Kemarin' | 'Sebelumnya' {
  const d = new Date(iso);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86_400_000;
  const ts = d.getTime();
  if (ts >= startToday) return 'Hari ini';
  if (ts >= startYesterday) return 'Kemarin';
  return 'Sebelumnya';
}

function StatusAvatar({ item }: { item: NotificationItem }) {
  const personName =
    (typeof item.data?.requesterName === 'string' && item.data.requesterName) ||
    (typeof item.data?.fullName === 'string' && item.data.fullName) ||
    null;

  if (personName && !personName.startsWith('Pengingat:')) {
    return <Avatar name={personName} size="sm" />;
  }

  if (item.severity === 'success') {
    return (
      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
        <CheckCircle2 className="size-4" />
      </div>
    );
  }
  if (item.severity === 'warning' || item.severity === 'critical') {
    return (
      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning">
        <AlertTriangle className="size-4" />
      </div>
    );
  }
  return (
    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
      <Info className="size-4" />
    </div>
  );
}

interface NotificationListProps {
  items: NotificationItem[];
  onNavigate?: () => void;
}

export function NotificationList({ items, onNavigate }: NotificationListProps) {
  const router = useRouter();
  const { markRead, unlockAccount } = useNotifications();
  const { requests: pinResetRequests, requestApprove, dismiss, actingId } = usePinReset();
  const { openReview } = useVoidReview();
  const [unlockingId, setUnlockingId] = React.useState<string | null>(null);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-center">
        <div className="flex size-10 items-center justify-center rounded-full bg-subtle text-ink-muted">
          <Bell className="size-5" />
        </div>
        <p className="text-sm text-ink-muted">Belum ada notifikasi</p>
      </div>
    );
  }

  const grouped = new Map<'Hari ini' | 'Kemarin' | 'Sebelumnya', NotificationItem[]>();
  for (const item of items) {
    const g = getDateGroup(item.created_at);
    const list = grouped.get(g) ?? [];
    list.push(item);
    grouped.set(g, list);
  }

  const handleRowOpen = (item: NotificationItem) => {
    if (!item.read_at) void markRead([item.id]);
    const voidReqId =
      item.type === 'order_void_requested' && !item.resolved_at && typeof item.data?.requestId === 'string'
        ? item.data.requestId
        : null;
    if (voidReqId) {
      onNavigate?.();
      openReview(voidReqId);
      return;
    }
    if (item.link) {
      onNavigate?.();
      router.push(item.link);
    }
  };

  return (
    <div className="space-y-4">
      {Array.from(grouped.entries()).map(([label, groupItems]) => (
        <div key={label} className="space-y-1.5">
          <p className="px-1 text-xs font-semibold text-ink-muted">{label}</p>
          <ul className="space-y-1">
            {groupItems.map((item) => {
              const unread = !item.read_at;
              const isResolved = Boolean(item.resolved_at);
              const requestId =
                typeof item.data?.requestId === 'string' ? item.data.requestId : null;
              const matchedPinReq = requestId
                ? pinResetRequests.find((r) => r.id === requestId) ?? {
                    id: requestId,
                    userId: String(item.data?.userId ?? ''),
                    fullName: String(item.data?.fullName ?? 'Karyawan'),
                    username: typeof item.data?.username === 'string' ? item.data.username : null,
                    phone: null,
                    role: 'cashier' as const,
                    requestedAt: item.created_at,
                  }
                : null;
              const lockedUsername =
                typeof item.data?.username === 'string' ? item.data.username : null;

              const isPendingAction =
                !isResolved &&
                (item.type === 'order_void_requested' ||
                  item.type === 'pin_reset_requested' ||
                  item.type === 'account_locked');

              return (
                <li key={item.id}>
                  <div
                    className={`min-h-14 space-y-2 rounded-lg p-2.5 transition-colors hover:bg-subtle motion-reduce:transition-none ${
                      unread ? 'bg-accent-soft/40' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleRowOpen(item)}
                        className="flex min-w-0 flex-1 items-start gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 rounded cursor-pointer"
                      >
                        <StatusAvatar item={item} />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-start gap-1.5">
                            <p
                              className={`line-clamp-2 text-sm leading-snug text-ink ${
                                unread ? 'font-semibold' : 'font-medium'
                              }`}
                            >
                              {item.title}
                            </p>
                            {unread && (
                              <span
                                aria-label="Belum dibaca"
                                className="mt-1.5 size-2 shrink-0 rounded-full bg-accent"
                              />
                            )}
                          </div>
                          {item.body && <p className="text-xs text-ink-muted">{item.body}</p>}
                          <p className="text-xs text-ink-muted">
                            {formatRelativeTime(item.created_at)}
                            {isPendingAction ? ' - Menunggu' : ''}
                          </p>
                          {isResolved && item.resolved_note && (
                            <p className="flex items-center gap-1 pt-0.5 text-xs text-ink-muted">
                              <Check className="size-3.5 shrink-0" />
                              <span>{item.resolved_note}</span>
                            </p>
                          )}
                        </div>
                      </button>

                      {!isResolved && item.type === 'order_void_requested' && requestId && (
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          className="shrink-0 min-h-11 md:min-h-9"
                          onClick={() => {
                            if (!item.read_at) void markRead([item.id]);
                            onNavigate?.();
                            openReview(requestId);
                          }}
                        >
                          Tinjau
                        </Button>
                      )}
                    </div>

                    {!isResolved && item.type === 'pin_reset_requested' && matchedPinReq && (
                      <div className="flex items-center gap-2 pl-10">
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          icon={<Check className="size-3.5" />}
                          disabled={actingId === matchedPinReq.id}
                          className="min-h-11 md:min-h-9"
                          onClick={() => {
                            onNavigate?.();
                            requestApprove(matchedPinReq);
                          }}
                        >
                          Setujui
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          icon={<X className="size-3.5" />}
                          isLoading={actingId === matchedPinReq.id}
                          disabled={actingId === matchedPinReq.id}
                          className="min-h-11 md:min-h-9"
                          onClick={() => void dismiss(matchedPinReq)}
                        >
                          Abaikan
                        </Button>
                      </div>
                    )}

                    {!isResolved && item.type === 'account_locked' && lockedUsername && (
                      <div className="pl-10">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          icon={<Unlock className="size-3.5" />}
                          isLoading={unlockingId === item.id}
                          disabled={unlockingId === item.id}
                          className="min-h-11 md:min-h-9"
                          onClick={() => {
                            setUnlockingId(item.id);
                            void unlockAccount(lockedUsername, item.dedupe_key).finally(() =>
                              setUnlockingId(null)
                            );
                          }}
                        >
                          Buka kunci
                        </Button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
