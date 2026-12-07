'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth/server-user';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { loadPermissionMatrix } from '@/lib/auth/server-permissions';
import { can } from '@/lib/auth/permissions';
import { generateSafePin } from '@/lib/auth/pin';
import { canResolveResetRequest, isRequestExpired } from '@/lib/auth/pin-reset-rules';
import { mapDbError } from '@/lib/db-errors';
import { notifyRecipients, resolveNotifications } from '@/lib/notifications/notify-server';
import type { UserRole } from '@/types/database.types';

const GENERIC_RESET_MSG =
  'Jika username terdaftar, permintaan reset sudah dikirim ke owner.';

export interface PinResetRequestItem {
  id: string;
  userId: string;
  fullName: string;
  username: string | null;
  phone: string | null;
  role: UserRole;
  requestedAt: string;
}

export type MyPinResetStatus = 'none' | 'pending' | 'approved' | 'dismissed' | 'expired';

async function getIp(): Promise<string> {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || 'unknown';
}

export async function requestPinResetAction(
  typedUsername?: string
): Promise<{ success: boolean; message: string; status?: MyPinResetStatus }> {
  const ip = await getIp();
  const admin = getAdminClient();
  const session = await getCurrentUser();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminAny = admin as any;

  const { data: ipCheck } = await adminAny.rpc('check_and_bump_throttle', {
    p_key: `rq:ip:${ip}`,
    p_limit: 5,
    p_window_mins: 60,
    p_lock_mins: 60,
  });
  if (ipCheck && !ipCheck.allowed) {
    return { success: true, message: GENERIC_RESET_MSG };
  }

  type TargetProf = { id: string; full_name: string; username: string | null; is_active: boolean };
  let prof: TargetProf | null = null;

  if (session) {
    const { data } = await admin
      .from('profiles')
      .select('id, full_name, username, is_active')
      .eq('id', session.user.id)
      .maybeSingle();
    prof = (data as TargetProf | null) ?? null;
  } else {
    const clean = typedUsername?.trim().toLowerCase() ?? '';
    if (!clean) return { success: true, message: GENERIC_RESET_MSG };

    const { data: uCheck } = await adminAny.rpc('check_and_bump_throttle', {
      p_key: `rq:u:${clean}`,
      p_limit: 3,
      p_window_mins: 60,
      p_lock_mins: 60,
    });
    if (uCheck && !uCheck.allowed) {
      return { success: true, message: GENERIC_RESET_MSG };
    }

    const { data } = await admin
      .from('profiles')
      .select('id, full_name, username, is_active')
      .eq('username', clean)
      .maybeSingle();
    prof = (data as TargetProf | null) ?? null;
  }

  const targetProf = prof as TargetProf | null;
  if (!targetProf || !targetProf.is_active) {
    return { success: true, message: GENERIC_RESET_MSG };
  }

  const { data: existing } = await adminAny
    .from('pin_reset_requests')
    .select('id, requested_at')
    .eq('user_id', targetProf.id)
    .eq('status', 'pending')
    .maybeSingle();

  if (existing) {
    if (isRequestExpired(existing.requested_at)) {
      await adminAny
        .from('pin_reset_requests')
        .update({ status: 'expired', resolved_at: new Date().toISOString() })
        .eq('id', existing.id);
    } else {
      return {
        success: true,
        message: session ? 'Permintaan reset PIN Anda sedang menunggu persetujuan.' : GENERIC_RESET_MSG,
        status: session ? 'pending' : undefined,
      };
    }
  }

  const { data: inserted, error: insertErr } = await adminAny
    .from('pin_reset_requests')
    .insert({ user_id: targetProf.id, status: 'pending' })
    .select('id')
    .single();

  if (insertErr) {
    return {
      success: false,
      message: mapDbError(insertErr),
    };
  }

  await adminAny.from('audit_logs').insert({
    actor_id: targetProf.id,
    action: 'pin_reset_requested',
    target_type: 'pin',
    target_id: targetProf.id,
    details: { full_name: targetProf.full_name, username: targetProf.username },
  });

  if (inserted?.id) {
    await notifyRecipients({
      type: 'pin_reset_requested',
      audience: { kind: 'pin_approvers' },
      data: {
        requestId: inserted.id,
        userId: targetProf.id,
        fullName: targetProf.full_name,
        username: targetProf.username,
      },
      dedupeKey: `pin_reset:${inserted.id}`,
      actorId: targetProf.id,
    });
  }

  revalidatePath('/settings');
  return {
    success: true,
    message: session ? 'Permintaan reset PIN dikirim ke owner.' : GENERIC_RESET_MSG,
    status: session ? 'pending' : undefined,
  };
}

export async function getMyPinResetStatusAction(): Promise<{
  status: MyPinResetStatus;
}> {
  const session = await getCurrentUser();
  if (!session) return { status: 'none' };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminAny = getAdminClient() as any;
  const { data } = await adminAny
    .from('pin_reset_requests')
    .select('status, requested_at')
    .eq('user_id', session.user.id)
    .order('requested_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data) return { status: 'none' };
  if (data.status === 'pending' && isRequestExpired(data.requested_at)) {
    return { status: 'expired' };
  }
  return { status: data.status as MyPinResetStatus };
}

export async function listPinResetRequestsAction(): Promise<{
  success: boolean;
  data: PinResetRequestItem[];
  error?: string;
}> {
  const session = await getCurrentUser();
  if (!session) return { success: true, data: [] };
  const matrix = await loadPermissionMatrix();
  const allowed = session.role === 'owner' || can(session.role, 'staff.reset_pin', matrix);
  if (!allowed) return { success: true, data: [] };

  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('pin_reset_requests')
    .select(
      'id, user_id, requested_at, profiles!pin_reset_requests_user_id_fkey(full_name, username, phone, role)'
    )
    .eq('status', 'pending')
    .order('requested_at', { ascending: false });

  if (error) {
    return {
      success: false,
      data: [],
      error: mapDbError(error),
    };
  }

  const rows = (data ?? []) as Array<{
    id: string;
    user_id: string;
    requested_at: string;
    profiles: {
      full_name: string;
      username: string | null;
      phone: string | null;
      role: UserRole;
    } | null;
  }>;

  return {
    success: true,
    data: rows
      .filter((row) => !isRequestExpired(row.requested_at) && row.profiles)
      .map((row) => ({
        id: row.id,
        userId: row.user_id,
        fullName: row.profiles!.full_name,
        username: row.profiles!.username,
        phone: row.profiles!.phone,
        role: row.profiles!.role,
        requestedAt: row.requested_at,
      })),
  };
}

export async function countPinResetRequestsAction(): Promise<number> {
  const res = await listPinResetRequestsAction();
  return res.data.length;
}

export async function approvePinResetAction(requestId: string): Promise<{
  success: boolean;
  error?: string;
  data?: { pin: string; fullName: string; username: string; phone: string | null };
}> {
  const session = await getCurrentUser();
  if (!session) return { success: false, error: 'Sesi tidak valid.' };
  const matrix = await loadPermissionMatrix();
  const hasResetPerm = can(session.role, 'staff.reset_pin', matrix);

  const admin = getAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminAny = admin as any;

  const { data: req, error: reqErr } = await adminAny
    .from('pin_reset_requests')
    .select('id, user_id, status, requested_at, resolved_by')
    .eq('id', requestId)
    .maybeSingle();

  if (reqErr) return { success: false, error: mapDbError(reqErr) };
  if (!req) return { success: false, error: 'Permintaan reset tidak ditemukan.' };
  if (req.status !== 'pending') {
    if (req.resolved_by) {
      const { data: resolver } = await admin
        .from('profiles')
        .select('full_name')
        .eq('id', req.resolved_by)
        .maybeSingle();
      const byName = (resolver as { full_name?: string } | null)?.full_name || 'Owner';
      return { success: false, error: `Sudah diproses oleh ${byName}.` };
    }
    return { success: false, error: 'Permintaan reset sudah tidak berlaku.' };
  }
  if (isRequestExpired(req.requested_at)) {
    return { success: false, error: 'Permintaan reset sudah kedaluwarsa.' };
  }

  const { data: target, error: targetErr } = await admin
    .from('profiles')
    .select('id, full_name, username, phone, role')
    .eq('id', req.user_id)
    .maybeSingle();

  if (targetErr) return { success: false, error: mapDbError(targetErr) };
  if (!target) return { success: false, error: 'Akun karyawan tidak ditemukan.' };

  if (
    !canResolveResetRequest({
      actorRole: session.role,
      actorId: session.user.id,
      targetRole: target.role,
      targetId: target.id,
      hasResetPermission: hasResetPerm,
    })
  ) {
    return { success: false, error: 'Anda tidak memiliki izin untuk menyetujui permintaan ini.' };
  }

  const tempPin = generateSafePin(target.username);
  const { error: setErr } = await adminAny.rpc('set_pin', {
    p_user_id: target.id,
    p_pin: tempPin,
    p_must_change: true,
  });
  if (setErr) return { success: false, error: mapDbError(setErr) };

  if (target.username) {
    await adminAny.rpc('unlock_pin', { p_username: target.username });
  }

  const { error: updErr } = await adminAny
    .from('pin_reset_requests')
    .update({
      status: 'approved',
      resolved_by: session.user.id,
      resolved_at: new Date().toISOString(),
    })
    .eq('id', requestId);

  if (updErr) return { success: false, error: mapDbError(updErr) };

  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (supabase as any).rpc('log_audit', {
    p_action: 'pin_reset_approved',
    p_target_type: 'pin',
    p_target_id: target.id,
    p_details: { full_name: target.full_name, username: target.username },
  });

  const actorName = session.displayName || 'Owner';
  await Promise.all([
    resolveNotifications(`pin_reset:${requestId}`, `Disetujui oleh ${actorName}`),
    notifyRecipients({
      type: 'pin_reset_approved',
      audience: { kind: 'user', userId: target.id },
      actorId: session.user.id,
    }),
  ]);

  revalidatePath('/settings');
  return {
    success: true,
    data: {
      pin: tempPin,
      fullName: target.full_name,
      username: target.username ?? '',
      phone: target.phone,
    },
  };
}

export async function dismissPinResetAction(
  requestId: string
): Promise<{ success: boolean; error?: string }> {
  const session = await getCurrentUser();
  if (!session) return { success: false, error: 'Sesi tidak valid.' };
  const matrix = await loadPermissionMatrix();
  const hasResetPerm = can(session.role, 'staff.reset_pin', matrix);

  const admin = getAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminAny = admin as any;

  const { data: req } = await adminAny
    .from('pin_reset_requests')
    .select('id, user_id, status')
    .eq('id', requestId)
    .maybeSingle();

  if (!req || req.status !== 'pending') {
    return { success: false, error: 'Permintaan tidak ditemukan.' };
  }

  const { data: target } = await admin
    .from('profiles')
    .select('id, full_name, username, role')
    .eq('id', req.user_id)
    .maybeSingle();

  if (
    !target ||
    !canResolveResetRequest({
      actorRole: session.role,
      actorId: session.user.id,
      targetRole: target.role,
      targetId: target.id,
      hasResetPermission: hasResetPerm,
    })
  ) {
    return { success: false, error: 'Anda tidak memiliki izin untuk mengabaikan permintaan ini.' };
  }

  const { error: updErr } = await adminAny
    .from('pin_reset_requests')
    .update({
      status: 'dismissed',
      resolved_by: session.user.id,
      resolved_at: new Date().toISOString(),
    })
    .eq('id', requestId);

  if (updErr) return { success: false, error: mapDbError(updErr) };

  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (supabase as any).rpc('log_audit', {
    p_action: 'pin_reset_dismissed',
    p_target_type: 'pin',
    p_target_id: target.id,
    p_details: { full_name: target.full_name, username: target.username },
  });

  const actorName = session.displayName || 'Owner';
  await Promise.all([
    resolveNotifications(`pin_reset:${requestId}`, `Diabaikan oleh ${actorName}`),
    notifyRecipients({
      type: 'pin_reset_dismissed',
      audience: { kind: 'user', userId: target.id },
      actorId: session.user.id,
    }),
  ]);

  revalidatePath('/settings');
  return { success: true };
}

export async function restorePinResetAction(
  requestId: string
): Promise<{ success: boolean; error?: string }> {
  const session = await getCurrentUser();
  if (!session) return { success: false, error: 'Sesi tidak valid.' };
  const matrix = await loadPermissionMatrix();
  const hasResetPerm = can(session.role, 'staff.reset_pin', matrix);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminAny = getAdminClient() as any;
  const { data: req } = await adminAny
    .from('pin_reset_requests')
    .select('id, user_id, status, resolved_by')
    .eq('id', requestId)
    .maybeSingle();

  if (!req || req.status !== 'dismissed') {
    return { success: false, error: 'Permintaan tidak dapat dikembalikan.' };
  }

  const { data: target } = await adminAny
    .from('profiles')
    .select('id, role')
    .eq('id', req.user_id)
    .maybeSingle();

  if (
    !target ||
    !canResolveResetRequest({
      actorRole: session.role,
      actorId: session.user.id,
      targetRole: target.role,
      targetId: target.id,
      hasResetPermission: hasResetPerm,
    })
  ) {
    return { success: false, error: 'Anda tidak memiliki izin.' };
  }

  const { error: updErr } = await adminAny
    .from('pin_reset_requests')
    .update({ status: 'pending', resolved_by: null, resolved_at: null })
    .eq('id', requestId);

  if (updErr) return { success: false, error: mapDbError(updErr) };
  const actorName = session.displayName || 'Owner';
  await Promise.all([
    resolveNotifications(`pin_reset:${requestId}`, `Diabaikan oleh ${actorName}`),
    notifyRecipients({
      type: 'pin_reset_dismissed',
      audience: { kind: 'user', userId: target.id },
      actorId: session.user.id,
    }),
  ]);

  revalidatePath('/settings');
  return { success: true };
}
