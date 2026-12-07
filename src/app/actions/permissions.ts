'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { loadPermissionMatrix } from '@/lib/auth/server-permissions';
import {
  normalizePermissionsForRole,
  type PermissionMatrix,
  type RolePermissionMap,
} from '@/lib/auth/permissions';
import { mapDbError } from '@/lib/db-errors';
import type { Json } from '@/types/database.types';

export async function getMyPermissionsAction(): Promise<PermissionMatrix> {
  return loadPermissionMatrix();
}

export async function saveRolePermissionsAction(
  role: 'manager' | 'cashier',
  permissions: RolePermissionMap
): Promise<{ success: boolean; error?: string; data?: RolePermissionMap }> {
  const normalized = normalizePermissionsForRole(permissions);
  const supabase = await createClient();

  const { data, error } = await (
    supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ data: RolePermissionMap | null; error: { code?: string; message?: string } | null }>
  )('save_role_permissions', {
    p_role: role,
    p_permissions: normalized as unknown as Json,
  });

  if (error) {
    return { success: false, error: mapDbError(error) };
  }

  const { notifyRecipients } = await import('@/lib/notifications/notify-server');
  await notifyRecipients({
    type: 'permissions_changed',
    audience: { kind: 'role', role },
  });

  revalidatePath('/settings');
  revalidatePath('/dashboard');
  revalidatePath('/reports');
  revalidatePath('/products');
  revalidatePath('/customers');
  revalidatePath('/orders');
  revalidatePath('/pos');

  return { success: true, data: data ?? normalized };
}
