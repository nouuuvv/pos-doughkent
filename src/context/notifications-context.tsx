'use client';

import * as React from 'react';
import { createClient } from '@/lib/supabase/client';
import { useUser } from '@/context/user-context';
import {
  listNotificationsAction,
  markAllReadAction,
  markReadAction,
  unlockAccountFromNotificationAction,
  type NotificationItem,
} from '@/app/actions/notifications';
import { selectToastableNotifications } from '@/lib/notifications/registry';
import { notify } from '@/lib/notify';

interface NotificationsContextValue {
  items: NotificationItem[];
  unreadCount: number;
  loading: boolean;
  hasMore: boolean;
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  setSuppressToasts: (suppressed: boolean) => void;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  markRead: (ids: string[]) => Promise<void>;
  markAllRead: () => Promise<void>;
  unlockAccount: (username: string, dedupeKey: string | null) => Promise<void>;
}

const NotificationsContext = React.createContext<NotificationsContextValue | null>(null);

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const { currentUser } = useUser();
  const userId = currentUser?.user.id ?? null;

  const [items, setItems] = React.useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = React.useState('');

  const suppressedRef = React.useRef(false);
  const deferredRef = React.useRef<NotificationItem[]>([]);
  const toastedIdsRef = React.useRef<Set<string>>(new Set());
  const initializedRef = React.useRef(false);
  const subscribedRef = React.useRef(false);
  const baseTitleRef = React.useRef<string>('');

  const emitToasts = React.useCallback((incoming: NotificationItem[]) => {
    const { toToast, deferred } = selectToastableNotifications(
      incoming,
      toastedIdsRef.current,
      suppressedRef.current
    );
    if (deferred.length > 0) {
      deferredRef.current = [...deferredRef.current, ...deferred];
    }
    for (const item of toToast) {
      const fn =
        item.severity === 'warning' || item.severity === 'critical'
          ? notify.warning
          : notify.info;
      fn(item.title, {
        action: { label: 'Buka', onClick: () => setPanelOpen(true) },
      });
      setLiveAnnouncement(item.title);
    }
  }, []);

  const setSuppressToasts = React.useCallback((suppressed: boolean) => {
    suppressedRef.current = suppressed;
    if (!suppressed && deferredRef.current.length > 0) {
      const pending = deferredRef.current;
      deferredRef.current = [];
      const unseen = pending.filter((n) => !toastedIdsRef.current.has(n.id));
      for (const n of unseen) toastedIdsRef.current.add(n.id);
      if (unseen.length === 1) {
        notify.info(unseen[0].title, {
          action: { label: 'Buka', onClick: () => setPanelOpen(true) },
        });
      } else if (unseen.length > 1) {
        notify.info(`${unseen.length} notifikasi baru`, {
          action: { label: 'Buka', onClick: () => setPanelOpen(true) },
        });
      }
    }
  }, []);

  const refresh = React.useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const res = await listNotificationsAction({ limit: 25 });
      if (!res.success) {
        if (res.error) notify.error(res.error);
        return;
      }
      setItems(res.items);
      setNextCursor(res.nextCursor);
      setUnreadCount(res.unreadCount);

      if (!initializedRef.current) {
        for (const item of res.items) toastedIdsRef.current.add(item.id);
        initializedRef.current = true;
      } else {
        emitToasts(res.items);
      }
    } finally {
      setLoading(false);
    }
  }, [userId, emitToasts]);

  // Initial fetch, Realtime subscription, 30s fallback poll, and window focus refetch
  React.useEffect(() => {
    if (!userId) return;
    const initId = window.setTimeout(() => void refresh(), 0);

    const supabase = createClient();
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void refresh();
        }
      )
      .subscribe((status) => {
        subscribedRef.current = status === 'SUBSCRIBED';
      });

    const intervalId = window.setInterval(() => {
      if (!subscribedRef.current) void refresh();
    }, 30_000);

    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearTimeout(initId);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
      void supabase.removeChannel(channel);
    };
  }, [userId, refresh]);

  // Document title "(N) Puri Donuts" while unread items exist
  React.useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!baseTitleRef.current) {
      baseTitleRef.current = document.title.replace(/^\(\d+\+?\)\s*/, '') || 'Puri Donuts';
    }
    const base = baseTitleRef.current;
    document.title = unreadCount > 0 ? `(${unreadCount}) ${base}` : base;
  }, [unreadCount]);

  const loadMore = React.useCallback(async () => {
    if (!nextCursor || loading) return;
    setLoading(true);
    try {
      const res = await listNotificationsAction({ cursor: nextCursor, limit: 25 });
      if (res.success) {
        setItems((prev) => [...prev, ...res.items]);
        setNextCursor(res.nextCursor);
        setUnreadCount(res.unreadCount);
      }
    } finally {
      setLoading(false);
    }
  }, [nextCursor, loading]);

  const markRead = React.useCallback(async (ids: string[]) => {
    if (ids.length === 0) return;
    const prevItems = items;
    const prevCount = unreadCount;
    const now = new Date().toISOString();
    setItems((prev) =>
      prev.map((item) => (ids.includes(item.id) && !item.read_at ? { ...item, read_at: now } : item))
    );
    setUnreadCount((c) => Math.max(0, c - ids.length));
    const res = await markReadAction(ids);
    if (!res.success) {
      setItems(prevItems);
      setUnreadCount(prevCount);
      notify.error(res.error || 'Gagal menandai notifikasi dibaca.');
    }
  }, [items, unreadCount]);

  const markAllRead = React.useCallback(async () => {
    const prevItems = items;
    const prevCount = unreadCount;
    const now = new Date().toISOString();
    setItems((prev) => prev.map((item) => (item.read_at ? item : { ...item, read_at: now })));
    setUnreadCount(0);
    const res = await markAllReadAction();
    if (!res.success) {
      setItems(prevItems);
      setUnreadCount(prevCount);
      notify.error(res.error || 'Gagal menandai semua notifikasi dibaca.');
    }
  }, [items, unreadCount]);

  const unlockAccount = React.useCallback(
    async (username: string, dedupeKey: string | null) => {
      const res = await unlockAccountFromNotificationAction(username, dedupeKey);
      if (res.success) {
        notify.success('Kunci akun dibuka.');
        await refresh();
      } else {
        notify.error(res.error || 'Gagal membuka kunci akun.');
      }
    },
    [refresh]
  );

  const value = React.useMemo<NotificationsContextValue>(
    () => ({
      items,
      unreadCount,
      loading,
      hasMore: Boolean(nextCursor),
      panelOpen,
      setPanelOpen,
      setSuppressToasts,
      refresh,
      loadMore,
      markRead,
      markAllRead,
      unlockAccount,
    }),
    [
      items,
      unreadCount,
      loading,
      nextCursor,
      panelOpen,
      setSuppressToasts,
      refresh,
      loadMore,
      markRead,
      markAllRead,
      unlockAccount,
    ]
  );

  return (
    <NotificationsContext.Provider value={value}>
      {children}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>
    </NotificationsContext.Provider>
  );
}

export function useNotifications(): NotificationsContextValue {
  const ctx = React.useContext(NotificationsContext);
  if (!ctx) {
    return {
      items: [],
      unreadCount: 0,
      loading: false,
      hasMore: false,
      panelOpen: false,
      setPanelOpen: () => {},
      setSuppressToasts: () => {},
      refresh: async () => {},
      loadMore: async () => {},
      markRead: async () => {},
      markAllRead: async () => {},
      unlockAccount: async () => {},
    };
  }
  return ctx;
}
