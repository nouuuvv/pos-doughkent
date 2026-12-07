import 'server-only';
import { getAdminClient } from '@/lib/supabase/admin';
import { loadPermissionMatrix } from '@/lib/auth/server-permissions';
import { can } from '@/lib/auth/permissions';
import {
  NOTIFICATION_TYPES,
  resolveNotificationLinkForRecipient,
  resolveRecipientIds,
  type CandidateRecipient,
  type NotificationAudienceSpec,
  type NotificationTypeKey,
} from './registry';
import type { UserRole } from '@/types/database.types';

export interface NotifyRecipientsInput {
  type: NotificationTypeKey;
  audience: NotificationAudienceSpec;
  data?: Record<string, unknown>;
  dedupeKey?: string | null;
  dedupeMinutes?: number;
  actorId?: string | null;
}

export async function notifyRecipients({
  type,
  audience,
  data = {},
  dedupeKey = null,
  dedupeMinutes,
  actorId = null,
}: NotifyRecipientsInput): Promise<void> {
  const def = NOTIFICATION_TYPES[type];
  if (!def) return;

  const admin = getAdminClient();
  const { data: profiles } = await admin
    .from('profiles')
    .select('id, role, is_active')
    .eq('is_active', true);

  if (!profiles || profiles.length === 0) return;

  const matrix = await loadPermissionMatrix();
  const candidates: CandidateRecipient[] = (
    profiles as Array<{ id: string; role: UserRole; is_active: boolean }>
  ).map((p) => ({
    id: p.id,
    role: p.role,
    is_active: p.is_active,
    hasResetPinPermission: can(p.role, 'staff.reset_pin', matrix),
  }));

  const recipientIds = resolveRecipientIds(candidates, audience, actorId);
  if (recipientIds.length === 0) return;

  const roleById = new Map(candidates.map((c) => [c.id, c.role]));
  const rendered = def.render(data);
  const windowMins = dedupeMinutes ?? ('dedupeMinutes' in def ? def.dedupeMinutes : 10) ?? 10;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminAny = admin as any;
  await Promise.all(
    recipientIds.map((userId) => {
      const recipientRole = roleById.get(userId) ?? 'cashier';
      const safeLink = resolveNotificationLinkForRecipient(rendered.link, recipientRole, matrix);
      return adminAny.rpc('create_notification', {
        p_user_id: userId,
        p_type: type,
        p_severity: def.severity,
        p_title: rendered.title,
        p_body: rendered.body,
        p_link: safeLink,
        p_data: data,
        p_dedupe_key: dedupeKey,
        p_dedupe_minutes: windowMins,
      });
    })
  );
}

export async function resolveNotifications(dedupeKey: string, note: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminAny = getAdminClient() as any;
  await adminAny.rpc('resolve_notifications', {
    p_dedupe_key: dedupeKey,
    p_note: note,
  });
}
