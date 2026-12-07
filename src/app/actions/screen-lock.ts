'use server';

import { cookies, headers } from 'next/headers';
import { getCurrentUser } from '@/lib/auth/server-user';
import { getAdminClient } from '@/lib/supabase/admin';
import { PIN_LENGTH } from '@/lib/auth/pin';

const SCREEN_LOCK_COOKIE = 'screen_locked';

export type UnlockPinResult =
  | { status: 'ok' }
  | { status: 'invalid'; attemptsLeft: number; error: string }
  | { status: 'locked'; lockedUntil: string; error: string }
  | { status: 'error'; error: string };

/**
 * Counter-privacy lock against customers at the register — not a replacement
 * for the Supabase auth session. Persisted in an httpOnly cookie so page
 * refreshes cannot bypass the lock overlay.
 */
export async function lockScreenAction(): Promise<{ success: boolean }> {
  const cookieStore = await cookies();
  cookieStore.set(SCREEN_LOCK_COOKIE, '1', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
  return { success: true };
}

export async function unlockWithPinAction(pin: string): Promise<UnlockPinResult> {
  const session = await getCurrentUser();
  if (!session) return { status: 'error', error: 'Sesi tidak valid.' };

  const username = session.profile?.username;
  if (!username) return { status: 'error', error: 'Akun belum memiliki username/PIN.' };
  if (!/^[0-9]{6}$/.test(pin) || pin.length !== PIN_LENGTH) {
    return { status: 'invalid', attemptsLeft: 5, error: 'PIN salah.' };
  }

  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || 'unknown';
  const admin = getAdminClient();

  const { data: verifyData, error: verifyErr } = await (
    admin.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{
      data: {
        status: 'ok' | 'invalid' | 'locked';
        attempts_left: number;
        locked_until: string | null;
      } | null;
      error: { message: string } | null;
    }>
  )('verify_pin', { p_username: username, p_pin: pin, p_ip: ip });

  if (verifyErr || !verifyData) {
    return { status: 'error', error: 'Gagal memverifikasi PIN.' };
  }

  if (verifyData.status === 'locked') {
    return {
      status: 'locked',
      lockedUntil: verifyData.locked_until || new Date(Date.now() + 60_000).toISOString(),
      error: 'Terlalu banyak percobaan gagal.',
    };
  }

  if (verifyData.status !== 'ok') {
    return {
      status: 'invalid',
      attemptsLeft: verifyData.attempts_left ?? 0,
      error: 'PIN salah.',
    };
  }

  const cookieStore = await cookies();
  cookieStore.delete(SCREEN_LOCK_COOKIE);
  return { status: 'ok' };
}
