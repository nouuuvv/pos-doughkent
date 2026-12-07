'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { usernameCheckSchema } from '@/lib/validation/auth';
import { mapDbError } from '@/lib/db-errors';

export interface AuthActionResult {
  success: boolean;
  error?: string;
}

/**
 * Server action untuk proses login menggunakan Supabase Auth.
 */
export async function loginAction(
  _prevState: AuthActionResult | null,
  formData: FormData
): Promise<AuthActionResult> {
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;
  const nextUrl = (formData.get('next') as string) || '/dashboard';

  if (!email || !password) {
    return {
      success: false,
      error: 'Email dan kata sandi wajib diisi.',
    };
  }

  const supabase = await createClient();

  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    let friendlyMessage = 'Gagal masuk. Periksa kembali email dan kata sandi Anda.';
    if (error.message.includes('Invalid login credentials')) {
      friendlyMessage = 'Email atau kata sandi tidak cocok. Silakan coba lagi.';
    } else if (error.message.includes('Email not confirmed')) {
      friendlyMessage = 'Email akun belum dikonfirmasi di Supabase.';
    } else if (error.message.includes('Too many requests')) {
      friendlyMessage = 'Terlalu banyak percobaan masuk. Mohon tunggu beberapa saat.';
    }

    return {
      success: false,
      error: friendlyMessage,
    };
  }

  // Redirect ke halaman tujuan setelah login berhasil
  redirect(nextUrl.startsWith('/') ? nextUrl : '/dashboard');
}

/**
 * Server action untuk proses logout pengguna dan penghapusan sesi.
 */
export async function logoutAction(): Promise<{ success: boolean }> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const cookieStore = await cookies();
  cookieStore.delete('screen_locked');
  return { success: true };
}

export type CheckUsernameResult =
  | { status: 'ok'; username: string }
  | { status: 'not_found' }
  | { status: 'email' }
  | { status: 'invalid'; error: string }
  | { status: 'rate_limited'; retryAfterSeconds: number }
  | { status: 'error'; error: string };

export async function checkUsername(raw: string): Promise<CheckUsernameResult> {
  const trimmed = raw.trim();
  if (trimmed.includes('@')) {
    return { status: 'email' };
  }

  const parsed = usernameCheckSchema.safeParse(trimmed);
  if (!parsed.success) {
    return {
      status: 'invalid',
      error: parsed.error.issues[0]?.message || 'Format username tidak valid.',
    };
  }

  const username = parsed.data;
  try {
    const h = await headers();
    const ip = h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || 'unknown';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const adminAny = getAdminClient() as any;

    const { data: ipThrottle } = await adminAny.rpc('check_and_bump_throttle', {
      p_key: `uc:ip:${ip}`,
      p_limit: 15,
      p_window_mins: 10,
      p_lock_mins: 10,
    });
    if (ipThrottle && !ipThrottle.allowed) {
      const retryAfterSeconds = ipThrottle.locked_until
        ? Math.max(1, Math.ceil((new Date(ipThrottle.locked_until).getTime() - Date.now()) / 1000))
        : 600;
      return { status: 'rate_limited', retryAfterSeconds };
    }

    const { data: userThrottle } = await adminAny.rpc('check_and_bump_throttle', {
      p_key: `uc:u:${username}`,
      p_limit: 8,
      p_window_mins: 10,
      p_lock_mins: 10,
    });
    if (userThrottle && !userThrottle.allowed) {
      const retryAfterSeconds = userThrottle.locked_until
        ? Math.max(1, Math.ceil((new Date(userThrottle.locked_until).getTime() - Date.now()) / 1000))
        : 600;
      return { status: 'rate_limited', retryAfterSeconds };
    }

    const { data: exists, error } = await adminAny.rpc('username_exists', {
      p_username: username,
    });
    if (error) {
      return { status: 'error', error: mapDbError(error) };
    }
    return exists === true ? { status: 'ok', username } : { status: 'not_found' };
  } catch (err) {
    return { status: 'error', error: mapDbError(err) };
  }
}
