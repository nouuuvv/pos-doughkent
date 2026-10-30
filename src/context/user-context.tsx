'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { CurrentUserSession } from '@/lib/auth/server-user';
import type { UserRole } from '@/types/database.types';
import { logoutAction } from '@/app/login/actions';

export interface UserContextType {
  currentUser: CurrentUserSession | null;
  role: UserRole;
  isOwner: boolean;
  isManager: boolean;
  isCashier: boolean;
  logout: () => Promise<void>;
}

const UserContext = React.createContext<UserContextType | undefined>(undefined);

export function UserProvider({
  initialUser,
  children,
}: {
  initialUser: CurrentUserSession | null;
  children: React.ReactNode;
}) {
  const [currentUser, setCurrentUser] = React.useState<CurrentUserSession | null>(initialUser);
  const router = useRouter();

  React.useEffect(() => {
    // Sinkronkan state auth listener jika ada perubahan sesi di client
    try {
      const supabase = createClient();
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange(async (event, session) => {
        if (event === 'SIGNED_OUT' || !session) {
          setCurrentUser(null);
          router.push('/login');
          return;
        }

        if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
          // Ambil profil terbaru dari tabel profiles
          const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .maybeSingle();

          setCurrentUser({
            user: {
              id: session.user.id,
              email: session.user.email,
            },
            profile: profile ?? null,
            role: profile?.role ?? 'cashier',
            displayName: profile?.full_name || session.user.email || 'Kasir',
            avatarUrl: profile?.avatar_url || null,
          });
        }
      });

      return () => {
        subscription.unsubscribe();
      };
    } catch {
      // Ignored jika env belum diset
    }
  }, [router]);

  const handleLogout = async () => {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Abaikan error client signOut
    }
    await logoutAction();
  };

  const role: UserRole = currentUser?.role ?? 'cashier';

  const value = React.useMemo<UserContextType>(
    () => ({
      currentUser,
      role,
      isOwner: role === 'owner',
      isManager: role === 'manager',
      isCashier: role === 'cashier',
      logout: handleLogout,
    }),
    [currentUser, role]
  );

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUser(): UserContextType {
  const context = React.useContext(UserContext);
  if (!context) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
}
