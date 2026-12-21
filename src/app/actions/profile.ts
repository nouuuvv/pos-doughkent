'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth/server-user';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { pinPolicy } from '@/lib/auth/pin';
import { staffPhoneSchema, staffUsernameSchema } from '@/lib/validation/staff';
import { mapDbError } from '@/lib/db-errors';

export async function getMyPinStatusAction(): Promise<{ has_pin: boolean; must_change: boolean }> {
  try {
    const supabase = await createClient();
    const { data } = await (
      supabase.rpc as unknown as (
        fn: string
      ) => Promise<{ data: { has_pin: boolean; must_change: boolean } | null }>
    )('my_pin_status');
    return data ?? { has_pin: false, must_change: false };
  } catch {
    return { has_pin: false, must_change: false };
  }
}

export async function createOwnPinAction(
  newPin: string
): Promise<{ success: boolean; error?: string }> {
  const session = await getCurrentUser();
  if (!session) return { success: false, error: 'Sesi tidak valid.' };

  const username = (session.profile as { username?: string | null } | null)?.username ?? null;
  if (!username) {
    return { success: false, error: 'Atur username terlebih dahulu sebelum membuat PIN.' };
  }

  const policy = pinPolicy(newPin, username);
  if (!policy.valid) return { success: false, error: policy.error };

  const admin = getAdminClient();
  const { error } = await (
    admin.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ error: { code?: string; message?: string } | null }>
  )('set_pin', { p_user_id: session.user.id, p_pin: newPin, p_must_change: false });

  if (error) return { success: false, error: mapDbError(error) };

  const supabase = await createClient();
  try {
    await (supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<unknown>)(
      'log_audit',
      { p_action: 'pin_set', p_target_type: 'staff', p_target_id: session.user.id, p_details: {} }
    );
  } catch {
    // Non-blocking
  }

  revalidatePath('/profile');
  return { success: true };
}

export async function changeOwnPinAction(
  currentPin: string,
  newPin: string
): Promise<{ success: boolean; error?: string; attemptsLeft?: number; lockedUntil?: string }> {
  const session = await getCurrentUser();
  if (!session) return { success: false, error: 'Sesi tidak valid.' };

  const username = (session.profile as { username?: string | null } | null)?.username ?? null;
  if (!username) return { success: false, error: 'Username belum diatur.' };

  if (currentPin === newPin) {
    return { success: false, error: 'PIN baru tidak boleh sama dengan PIN saat ini.' };
  }

  const policy = pinPolicy(newPin, username);
  if (!policy.valid) return { success: false, error: policy.error };

  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || 'unknown';
  const admin = getAdminClient();

  const { data: verify } = await (
    admin.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{
      data: { status: string; attempts_left: number; locked_until: string | null } | null;
    }>
  )('verify_pin', { p_username: username, p_pin: currentPin, p_ip: ip });

  if (!verify || verify.status === 'locked') {
    return {
      success: false,
      error: 'Terlalu banyak percobaan gagal. Coba lagi nanti.',
      lockedUntil: verify?.locked_until ?? undefined,
    };
  }
  if (verify.status !== 'ok') {
    return {
      success: false,
      error: `PIN saat ini salah. Sisa percobaan: ${verify.attempts_left}`,
      attemptsLeft: verify.attempts_left,
    };
  }

  const { error } = await (
    admin.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ error: { code?: string; message?: string } | null }>
  )('set_pin', { p_user_id: session.user.id, p_pin: newPin, p_must_change: false });

  if (error) return { success: false, error: mapDbError(error) };

  const supabase = await createClient();
  try {
    await (supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<unknown>)(
      'log_audit',
      { p_action: 'pin_changed', p_target_type: 'staff', p_target_id: session.user.id, p_details: {} }
    );
  } catch {
    // Non-blocking
  }

  revalidatePath('/profile');
  return { success: true };
}

export async function updateOwnProfileAction(input: {
  fullName: string;
  phone?: string | null;
  username?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  const session = await getCurrentUser();
  if (!session) return { success: false, error: 'Sesi tidak valid.' };

  const fullName = input.fullName.trim();
  if (fullName.length < 2 || fullName.length > 60) {
    return { success: false, error: 'Nama lengkap harus 2–60 karakter.' };
  }

  const phoneParsed = staffPhoneSchema.safeParse(input.phone ?? '');
  if (!phoneParsed.success) {
    return { success: false, error: phoneParsed.error.issues[0]?.message || 'Nomor HP tidak valid.' };
  }

  const patch: { full_name: string; phone: string | null; username?: string | null } = {
    full_name: fullName,
    phone: phoneParsed.data,
  };
  if (session.role === 'owner' && input.username !== undefined) {
    if (input.username && input.username.trim()) {
      const userParsed = staffUsernameSchema.safeParse(input.username);
      if (!userParsed.success) {
        return {
          success: false,
          error: userParsed.error.issues[0]?.message || 'Username tidak valid.',
        };
      }
      patch.username = userParsed.data;
    } else {
      patch.username = null;
    }
  }

  const supabase = await createClient();
  const { error } = await supabase.from('profiles').update(patch).eq('id', session.user.id);
  if (error) return { success: false, error: mapDbError(error) };

  revalidatePath('/profile');
  return { success: true };
}

export async function changePinWithPasswordAction(
  password: string,
  newPin: string
): Promise<{ success: boolean; error?: string }> {
  const session = await getCurrentUser();
  if (!session) return { success: false, error: 'Sesi tidak valid.' };

  const prof = session.profile;
  if (!prof || prof.has_password === false) {
    return { success: false, error: 'Akun ini tidak menggunakan kata sandi.' };
  }

  const policy = pinPolicy(newPin, prof.username);
  if (!policy.valid) return { success: false, error: policy.error };

  const admin = getAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminAny = admin as any;

  const { data: throttle } = await adminAny.rpc('check_and_bump_throttle', {
    p_key: `pw:${session.user.id}`,
    p_limit: 5,
    p_window_mins: 15,
    p_lock_mins: 15,
  });
  if (throttle && !(throttle as { allowed: boolean }).allowed) {
    return { success: false, error: 'Terlalu banyak percobaan gagal. Coba lagi 15 menit lagi.' };
  }

  const email = session.user.email;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!email || !url || !anon) {
    return { success: false, error: 'Gagal memverifikasi kata sandi.' };
  }

  const { createClient: createIsolatedClient } = await import('@supabase/supabase-js');
  const isolated = createIsolatedClient(url, anon, { auth: { persistSession: false } });
  const { error: signInErr } = await isolated.auth.signInWithPassword({ email, password });
  if (signInErr) {
    return { success: false, error: 'Kata sandi salah.' };
  }

  await adminAny.rpc('clear_throttle', { p_key: `pw:${session.user.id}` });

  const { data: samePin } = await adminAny.rpc('is_same_pin', {
    p_user_id: session.user.id,
    p_pin: newPin,
  });
  if (samePin === true) {
    return { success: false, error: 'PIN baru tidak boleh sama dengan PIN saat ini.' };
  }

  const { error: setErr } = await adminAny.rpc('set_pin', {
    p_user_id: session.user.id,
    p_pin: newPin,
    p_must_change: false,
  });
  if (setErr) return { success: false, error: 'Gagal menyimpan PIN baru.' };

  const supabase = await createClient();
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any).rpc('log_audit', {
      p_action: 'pin_changed_with_password',
      p_target_type: 'staff',
        p_target_id: session.user.id,
        p_details: {},
      }
    );
  } catch {
    // Non-blocking
  }

  revalidatePath('/profile');
  return { success: true };
}

export async function updateProfileAvatarAction(
  avatarUrl: string | null
): Promise<{ success: boolean; avatarUrl?: string | null; error?: string }> {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return { success: false, error: 'Sesi Anda telah berakhir. Silakan login kembali.' };
    }

    if (avatarUrl !== null) {
      const { isOwnedAvatarUrl } = await import('@/lib/profile/avatar-utils');
      if (!isOwnedAvatarUrl(avatarUrl, session.user.id)) {
        return { success: false, error: 'Path foto profil tidak valid.' };
      }
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from('profiles')
      .update({ avatar_url: avatarUrl })
      .eq('id', session.user.id);

    if (error) {
      return { success: false, error: error.message || 'Gagal menyimpan foto profil.' };
    }

    revalidatePath('/', 'layout');
    revalidatePath('/profile');

    return { success: true, avatarUrl };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Gagal menyimpan foto profil.',
    };
  }
}
