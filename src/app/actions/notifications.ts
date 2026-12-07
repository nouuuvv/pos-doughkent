'use server';

import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth/server-user';
import { mapDbError } from '@/lib/db-errors';
import { resolveNotifications } from '@/lib/notifications/notify-server';
import { unlockStaffPin } from '@/app/actions/staff';
import { formatPersonName } from '@/lib/format/person-name';

export interface NotificationItem {
  id: string;
  user_id: string;
  type: string;
  severity: 'info' | 'success' | 'warning' | 'critical';
  title: string;
  body: string | null;
  link: string | null;
  data: Record<string, unknown>;
  dedupe_key: string | null;
  created_at: string;
  read_at: string | null;
  resolved_at: string | null;
  resolved_note: string | null;
}

export async function listNotificationsAction(opts?: {
  cursor?: string | null;
  unreadOnly?: boolean;
  limit?: number;
}): Promise<{
  success: boolean;
  items: NotificationItem[];
  nextCursor: string | null;
  unreadCount: number;
  error?: string;
}> {
  const session = await getCurrentUser();
  if (!session) {
    return { success: true, items: [], nextCursor: null, unreadCount: 0 };
  }

  const limit = Math.min(Math.max(opts?.limit ?? 20, 1), 50);
  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;

  let query = db
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit + 1);

  if (opts?.unreadOnly) {
    query = query.is('read_at', null);
  }
  if (opts?.cursor) {
    query = query.lt('created_at', opts.cursor);
  }

  const [{ data, error }, { count }] = await Promise.all([
    query,
    db.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null),
  ]);

  if (error) {
    return {
      success: false,
      items: [],
      nextCursor: null,
      unreadCount: 0,
      error: mapDbError(error),
    };
  }

  const rows = (data ?? []) as NotificationItem[];
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? page[page.length - 1]?.created_at ?? null : null;

  return {
    success: true,
    items: page,
    nextCursor,
    unreadCount: count ?? 0,
  };
}

export async function markReadAction(
  ids: string[]
): Promise<{ success: boolean; count: number; error?: string }> {
  if (ids.length === 0) return { success: true, count: 0 };
  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', ids)
    .is('read_at', null)
    .select('id');

  if (error) return { success: false, count: 0, error: mapDbError(error) };
  const count = Array.isArray(data) ? data.length : 0;
  if (count === 0) {
    return { success: false, count: 0, error: 'Notifikasi tidak dapat ditandai sudah dibaca.' };
  }
  return { success: true, count };
}

export async function markAllReadAction(): Promise<{
  success: boolean;
  count: number;
  error?: string;
}> {
  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .is('read_at', null)
    .select('id');

  if (error) return { success: false, count: 0, error: mapDbError(error) };
  return { success: true, count: Array.isArray(data) ? data.length : 0 };
}

export async function unlockAccountFromNotificationAction(
  username: string,
  dedupeKey: string | null
): Promise<{ success: boolean; error?: string }> {
  const session = await getCurrentUser();
  if (!session) return { success: false, error: 'Sesi tidak valid.' };

  const res = await unlockStaffPin(username);
  if (!res.success) return res;

  if (dedupeKey) {
    const actorName = formatPersonName(session.profile?.full_name, session.role);
    await resolveNotifications(dedupeKey, `Dibuka oleh ${actorName}`);
  }
  return { success: true };
}
