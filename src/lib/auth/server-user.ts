import { unstable_rethrow } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { Database, UserRole } from '@/types/database.types';

export type UserProfile = Database['public']['Tables']['profiles']['Row'];

export interface CurrentUserSession {
  user: {
    id: string;
    email?: string;
  };
  profile: UserProfile | null;
  role: UserRole;
  displayName: string;
  avatarUrl: string | null;
}

/**
 * Mengambil data pengguna aktif dan profil otoritas dari tabel profiles di sisi server.
 * Mencegah manipulasi role dari client frontend.
 */
export async function getCurrentUser(): Promise<CurrentUserSession | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return null;
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if ((profile as { is_active?: boolean } | null)?.is_active === false) {
      await supabase.auth.signOut();
      return null;
    }

    const role: UserRole = profile?.role ?? 'cashier';
    const displayName = profile?.full_name || user.email || 'Kasir Puri Donuts';
    const avatarUrl = profile?.avatar_url || null;

    return {
      user: {
        id: user.id,
        email: user.email,
      },
      profile: profile ?? null,
      role,
      displayName,
      avatarUrl,
    };
  } catch (err) {
    unstable_rethrow(err);
    console.error('Gagal mengambil data user aktif:', err);
    return null;
  }
}
