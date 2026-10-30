'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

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
export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}
