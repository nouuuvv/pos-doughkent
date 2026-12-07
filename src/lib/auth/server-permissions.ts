import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser, type CurrentUserSession } from '@/lib/auth/server-user';
import {
  buildMatrixFromRows,
  can,
  DEFAULT_PERMISSION_MATRIX,
  type MenuPermissionKey,
  type PermissionKey,
  type PermissionMatrix,
} from '@/lib/auth/permissions';
import { getFirstAllowedHref, MENU_ITEMS, type MenuKey } from '@/lib/auth/menu';

export async function loadPermissionMatrix(): Promise<PermissionMatrix> {
  try {
    const supabase = await createClient();
    const { data } = await (
      supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => Promise<{
            data: Array<{ role: string; permission: string; allowed: boolean }> | null;
          }>;
        };
      }
    )
      .from('role_permissions')
      .select('role, permission, allowed');

    return buildMatrixFromRows(data);
  } catch {
    return DEFAULT_PERMISSION_MATRIX;
  }
}

export async function requirePermission(
  key: PermissionKey
): Promise<
  | { ok: true; session: CurrentUserSession; matrix: PermissionMatrix }
  | { ok: false; error: string }
> {
  const session = await getCurrentUser();
  if (!session) {
    return { ok: false, error: 'Sesi tidak valid. Silakan masuk kembali.' };
  }
  const matrix = await loadPermissionMatrix();
  if (!can(session.role, key, matrix)) {
    return { ok: false, error: 'Anda tidak memiliki izin untuk tindakan ini.' };
  }
  return { ok: true, session, matrix };
}

export async function requireMenu(menuKey: MenuKey): Promise<{
  session: CurrentUserSession;
  matrix: PermissionMatrix;
}> {
  const session = await getCurrentUser();
  if (!session) redirect('/login');

  const matrix = await loadPermissionMatrix();
  const item = MENU_ITEMS.find((m) => m.key === menuKey);
  const perm: MenuPermissionKey = item ? item.permission : 'menu.pos';

  if (!can(session.role, perm, matrix)) {
    const fallback = getFirstAllowedHref(session.role, matrix);
    redirect(`${fallback}?denied=${menuKey}`);
  }
  return { session, matrix };
}
