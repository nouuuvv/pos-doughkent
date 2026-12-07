'use server';

import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { loadPermissionMatrix } from '@/lib/auth/server-permissions';
import { getFirstAllowedHref } from '@/lib/auth/menu';
import { PIN_LENGTH } from '@/lib/auth/pin';
import type { UserRole } from '@/types/database.types';

export type PinLoginResult =
  | { status: 'ok'; redirectTo: string }
  | { status: 'invalid'; attemptsLeft: number; error: string }
  | { status: 'locked'; lockedUntil: string; error: string }
  | { status: 'error'; error: string };

async function getClientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return h.get('x-real-ip') || 'unknown';
}

export async function loginWithPinAction(
  username: string,
  pin: string
): Promise<PinLoginResult> {
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser || !/^[0-9]{6}$/.test(pin) || pin.length !== PIN_LENGTH) {
    return { status: 'invalid', attemptsLeft: 5, error: 'PIN salah.' };
  }

  try {
    const ip = await getClientIp();
    const admin = getAdminClient();

    const { data: verifyData, error: verifyErr } = await (
      admin.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{
        data: {
          status: 'ok' | 'invalid' | 'locked';
          user_id: string | null;
          must_change: boolean;
          attempts_left: number;
          locked_until: string | null;
        } | null;
        error: { message: string } | null;
      }>
    )('verify_pin', { p_username: cleanUser, p_pin: pin, p_ip: ip });

    if (verifyErr || !verifyData) {
      return { status: 'error', error: 'Gagal memverifikasi PIN. Coba lagi.' };
    }

    if (verifyData.status === 'locked') {
      const { data: lockedProf } = await admin
        .from('profiles')
        .select('id, full_name, username')
        .eq('username', cleanUser)
        .maybeSingle();
      if (lockedProf) {
        const { notifyRecipients } = await import('@/lib/notifications/notify-server');
        await notifyRecipients({
          type: 'account_locked',
          audience: { kind: 'pin_approvers' },
          data: {
            userId: lockedProf.id,
            fullName: lockedProf.full_name,
            username: lockedProf.username ?? cleanUser,
          },
          dedupeKey: `account_locked:${cleanUser}`,
          dedupeMinutes: 30,
          actorId: lockedProf.id,
        });
      }
      return {
        status: 'locked',
        lockedUntil: verifyData.locked_until || new Date(Date.now() + 60_000).toISOString(),
        error: 'Terlalu banyak percobaan gagal.',
      };
    }

    if (verifyData.status !== 'ok' || !verifyData.user_id) {
      return {
        status: 'invalid',
        attemptsLeft: verifyData.attempts_left ?? 0,
        error: 'PIN salah.',
      };
    }

    const { data: userRes, error: userErr } = await admin.auth.admin.getUserById(
      verifyData.user_id
    );
    const email = userRes?.user?.email;
    if (userErr || !email) {
      return { status: 'error', error: 'Akun tidak dapat dimuat.' };
    }

    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email,
    });
    const tokenHash = linkData?.properties?.hashed_token;
    if (linkErr || !tokenHash) {
      return { status: 'error', error: 'Gagal membuat sesi masuk.' };
    }

    const supabase = await createClient();
    const { error: otpErr } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'magiclink',
    });
    if (otpErr) {
      return { status: 'error', error: 'Gagal mengaktifkan sesi masuk.' };
    }

    if (verifyData.must_change) {
      return { status: 'ok', redirectTo: '/profile/pin-baru' };
    }

    const { data: prof } = await admin
      .from('profiles')
      .select('role')
      .eq('id', verifyData.user_id)
      .maybeSingle();

    const matrix = await loadPermissionMatrix();
    const role = (prof?.role as UserRole | undefined) ?? 'cashier';
    return { status: 'ok', redirectTo: getFirstAllowedHref(role, matrix) };
  } catch {
    return { status: 'error', error: 'Koneksi bermasalah. Coba lagi.' };
  }
}
