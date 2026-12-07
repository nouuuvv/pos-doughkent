'use server';

import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth/server-user';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import {
  usernameToInternalEmail,
  validateCreateStaff,
  validateResetPassword,
  validateUpdateStaff,
  type CreateStaffInput,
  type UpdateStaffInput,
} from '@/lib/services/staff-validator';
import type { Json } from '@/types/database.types';

export interface StaffActionResult<T = undefined> {
  success: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  data?: T;
}

async function requireActiveOwner() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, error: 'Sesi tidak valid. Silakan masuk kembali.' };

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', user.user.id)
    .maybeSingle();

  const row = profile as { id: string; role: string; is_active?: boolean } | null;
  if (!row || row.role !== 'owner' || row.is_active === false) {
    return { ok: false as const, error: 'Hanya pemilik toko yang dapat mengelola karyawan.' };
  }
  return { ok: true as const, actorId: row.id, supabase };
}

async function writeAudit(
  supabase: Awaited<ReturnType<typeof createClient>>,
  action: string,
  targetId: string,
  details: Record<string, unknown> = {}
) {
  try {
    await (supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<unknown>)(
      'log_audit',
      {
        p_action: action,
        p_target_type: 'staff',
        p_target_id: targetId,
        p_details: details as Json,
      }
    );
  } catch {
    // Non-blocking audit log write.
  }
}

export async function checkUsernameAvailable(username: string): Promise<{ available: boolean }> {
  const auth = await requireActiveOwner();
  if (!auth.ok) return { available: false };
  const normalized = username.trim().toLowerCase();
  if (!normalized) return { available: false };

  const admin = getAdminClient();
  const { data } = await admin
    .from('profiles')
    .select('id')
    .eq('username', normalized)
    .maybeSingle();

  return { available: !data };
}

export async function createStaff(
  input: CreateStaffInput
): Promise<StaffActionResult<{ id: string; username: string; fullName: string }>> {
  const auth = await requireActiveOwner();
  if (!auth.ok) return { success: false, error: auth.error };

  const checked = validateCreateStaff(input);
  if (!checked.valid || !checked.data) {
    return {
      success: false,
      error: 'Periksa kembali data karyawan.',
      fieldErrors: checked.fieldErrors,
    };
  }

  const { fullName, username, role, phone, password } = checked.data;
  const admin = getAdminClient();

  const { data: existing } = await admin
    .from('profiles')
    .select('id')
    .eq('username', username)
    .maybeSingle();
  if (existing) {
    return {
      success: false,
      error: 'Username sudah dipakai.',
      fieldErrors: { username: 'Username sudah digunakan karyawan lain.' },
    };
  }

  const internalEmail = usernameToInternalEmail(username);
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: internalEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (createErr || !created.user) {
    return {
      success: false,
      error: createErr?.message || 'Gagal membuat akun karyawan.',
    };
  }

  const newUserId = created.user.id;
  const { error: profileErr } = await admin
    .from('profiles')
    .update({
      full_name: fullName,
      role,
      username,
      phone,
      is_active: true,
    })
    .eq('id', newUserId);

  if (profileErr) {
    await admin.auth.admin.deleteUser(newUserId);
    return { success: false, error: 'Gagal menyimpan profil karyawan. Akun dibatalkan.' };
  }

  await writeAudit(auth.supabase, 'staff.create', newUserId, { username, role, fullName });
  revalidatePath('/settings');
  return { success: true, data: { id: newUserId, username, fullName } };
}

export async function updateStaff(input: UpdateStaffInput): Promise<StaffActionResult> {
  const auth = await requireActiveOwner();
  if (!auth.ok) return { success: false, error: auth.error };

  const checked = validateUpdateStaff(input);
  if (!checked.valid || !checked.data) {
    return {
      success: false,
      error: 'Periksa kembali data karyawan.',
      fieldErrors: checked.fieldErrors,
    };
  }

  const { id, fullName, role, phone } = checked.data;
  if (id === auth.actorId) {
    return { success: false, error: 'Anda tidak dapat mengubah peran akun sendiri.' };
  }

  const admin = getAdminClient();
  const { data: target } = await admin
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', id)
    .maybeSingle();

  const targetRow = target as { id: string; role: string; is_active?: boolean } | null;
  if (!targetRow) return { success: false, error: 'Karyawan tidak ditemukan.' };
  if (targetRow.role === 'owner') {
    return { success: false, error: 'Peran pemilik toko tidak dapat diubah.' };
  }

  const { error } = await admin
    .from('profiles')
    .update({ full_name: fullName, role, phone })
    .eq('id', id);

  if (error) return { success: false, error: 'Gagal memperbarui data karyawan.' };

  await writeAudit(auth.supabase, 'staff.update', id, { fullName, role, phone });
  revalidatePath('/settings');
  return { success: true };
}

export async function setStaffActive(id: string, isActive: boolean): Promise<StaffActionResult> {
  const auth = await requireActiveOwner();
  if (!auth.ok) return { success: false, error: auth.error };

  if (id === auth.actorId && !isActive) {
    return { success: false, error: 'Anda tidak dapat menonaktifkan akun sendiri.' };
  }

  const admin = getAdminClient();
  const { data: target } = await admin
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', id)
    .maybeSingle();

  const targetRow = target as { id: string; role: string; is_active?: boolean } | null;
  if (!targetRow) return { success: false, error: 'Karyawan tidak ditemukan.' };

  if (targetRow.role === 'owner' && !isActive) {
    const { count } = await admin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'owner')
      .eq('is_active', true);

    if ((count ?? 0) <= 1) {
      return { success: false, error: 'Harus selalu ada minimal satu pemilik toko yang aktif.' };
    }
  }

  const { error: profErr } = await admin
    .from('profiles')
    .update({ is_active: isActive })
    .eq('id', id);

  if (profErr) return { success: false, error: 'Gagal mengubah status karyawan.' };

  const { error: banErr } = await admin.auth.admin.updateUserById(id, {
    ban_duration: isActive ? 'none' : '876000h',
  });

  if (banErr) {
    await admin
      .from('profiles')
      .update({ is_active: !isActive })
      .eq('id', id);
    return { success: false, error: 'Gagal memperbarui status sesi akun.' };
  }

  await writeAudit(auth.supabase, isActive ? 'staff.activate' : 'staff.deactivate', id, {
    isActive,
  });
  revalidatePath('/settings');
  return { success: true };
}

export async function resetStaffPassword(
  id: string,
  newPassword: string
): Promise<StaffActionResult> {
  const auth = await requireActiveOwner();
  if (!auth.ok) return { success: false, error: auth.error };

  const checked = validateResetPassword(newPassword);
  if (!checked.valid) return { success: false, error: checked.error };

  const admin = getAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, { password: newPassword });
  if (error) return { success: false, error: 'Gagal mengatur ulang kata sandi.' };

  await writeAudit(auth.supabase, 'staff.reset_password', id, {});
  return { success: true };
}

export async function resetStaffPin(
  id: string,
  newPin: string
): Promise<StaffActionResult> {
  const auth = await requireActiveOwner();
  if (!auth.ok) return { success: false, error: auth.error };

  const { pinPolicy } = await import('@/lib/auth/pin');
  const policy = pinPolicy(newPin);
  if (!policy.valid) return { success: false, error: policy.error };

  const admin = getAdminClient();
  const { error } = await (
    admin.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ error: { code?: string; message?: string } | null }>
  )('set_pin', { p_user_id: id, p_pin: newPin, p_must_change: true });

  if (error) return { success: false, error: 'Gagal mengatur ulang PIN.' };

  await writeAudit(auth.supabase, 'pin_reset', id, {});
  const { notifyRecipients } = await import('@/lib/notifications/notify-server');
  await notifyRecipients({
    type: 'pin_reset_by_owner',
    audience: { kind: 'user', userId: id },
    actorId: auth.actorId,
  });
  revalidatePath('/settings');
  return { success: true };
}

export async function unlockStaffPin(username: string): Promise<StaffActionResult> {
  const auth = await requireActiveOwner();
  if (!auth.ok) return { success: false, error: auth.error };

  const admin = getAdminClient();
  const { error } = await (
    admin.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ error: { code?: string; message?: string } | null }>
  )('unlock_pin', { p_username: username });

  if (error) return { success: false, error: 'Gagal membuka kunci PIN.' };

  await writeAudit(auth.supabase, 'pin_unlocked', username, {});
  return { success: true };
}
