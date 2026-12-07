'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { CurrentUserSession } from '@/lib/auth/server-user';
import type { UserRole } from '@/types/database.types';
import { logoutAction } from '@/app/login/actions';
import { getMyPermissionsAction } from '@/app/actions/permissions';
import {
  can,
  DEFAULT_PERMISSION_MATRIX,
  type PermissionKey,
  type PermissionMatrix,
} from '@/lib/auth/permissions';

export interface UserContextType {
  currentUser: CurrentUserSession | null;
  role: UserRole;
  isOwner: boolean;
  isManager: boolean;
  isCashier: boolean;
  permissions: PermissionMatrix;
  logout: () => Promise<void>;
}

const UserContext = React.createContext<UserContextType | undefined>(undefined);

export function UserProvider({
  initialUser,
  initialPermissions = DEFAULT_PERMISSION_MATRIX,
  children,
}: {
  initialUser: CurrentUserSession | null;
  initialPermissions?: PermissionMatrix;
  children: React.ReactNode;
}) {
  const [currentUser, setCurrentUser] = React.useState<CurrentUserSession | null>(initialUser);
  const [permissions, setPermissions] = React.useState<PermissionMatrix>(initialPermissions);
  const [prevInitialPermissions, setPrevInitialPermissions] = React.useState(initialPermissions);
  if (prevInitialPermissions !== initialPermissions) {
    setPrevInitialPermissions(initialPermissions);
    setPermissions(initialPermissions);
  }
  const router = useRouter();

  React.useEffect(() => {
    if (!currentUser) return;
    let active = true;
    const refresh = () => {
      void getMyPermissionsAction()
        .then((next) => {
          if (active) setPermissions(next);
        })
        .catch(() => {
          // Ignore transient network errors
        });
    };
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(refresh, 60_000);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [currentUser]);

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
      window.localStorage.removeItem('pos-last-username');
    } catch {
      // Ignore storage error
    }
    try {
      await logoutAction();
    } catch {
      try {
        const supabase = createClient();
        await supabase.auth.signOut();
      } catch {
        // Ignore client signOut error
      }
    }
    setCurrentUser(null);
    window.location.assign('/login');
  };

  const role: UserRole = currentUser?.role ?? 'cashier';

  const value = React.useMemo<UserContextType>(
    () => ({
      currentUser,
      role,
      isOwner: role === 'owner',
      isManager: role === 'manager',
      isCashier: role === 'cashier',
      permissions,
      logout: handleLogout,
    }),
    [currentUser, role, permissions]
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

export function useCan(key: PermissionKey): boolean {
  const { role, permissions } = useUser();
  return can(role, key, permissions);
}
