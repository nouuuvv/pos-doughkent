'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Segmented } from '@/components/ui/segmented';
import { useNotifications } from '@/context/notifications-context';
import { NotificationList } from './notification-list';

type Tab = 'all' | 'unread';

const TAB_OPTIONS: readonly { value: Tab; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'unread', label: 'Belum dibaca' },
];

export function NotificationsPageView() {
  const { items, unreadCount, loading, hasMore, loadMore, markAllRead } = useNotifications();
  const [tab, setTab] = React.useState<Tab>('all');

  const filtered = React.useMemo(
    () => (tab === 'unread' ? items.filter((i) => !i.read_at) : items),
    [items, tab]
  );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-ink">Notifikasi</h1>
        {unreadCount > 0 && (
          <Button variant="secondary" size="sm" onClick={() => void markAllRead()}>
            Tandai semua dibaca
          </Button>
        )}
      </div>

      <Segmented
        options={TAB_OPTIONS}
        value={tab}
        onChange={setTab}
        aria-label="Filter notifikasi"
      />

      <Card>
        <CardContent className="space-y-4">
          <NotificationList items={filtered} />
          {hasMore && (
            <div className="flex justify-center pt-2">
              <Button variant="secondary" size="sm" isLoading={loading} onClick={() => void loadMore()}>
                Muat lebih lanjut
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
