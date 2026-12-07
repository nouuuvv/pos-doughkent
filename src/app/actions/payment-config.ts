'use server';

import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth/server-user';
import { createClient } from '@/lib/supabase/server';
import { paymentConfigSchema } from '@/lib/validation/payment';
import { zodToFieldErrors } from '@/lib/validation/common';
import { mapDbError } from '@/lib/db-errors';
import type { PaymentConfig } from '@/types/settings';
import type { Json } from '@/types/database.types';

export async function updatePaymentConfigAction(
  raw: PaymentConfig
): Promise<{
  success: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  data?: PaymentConfig;
}> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: 'Sesi tidak valid. Silakan masuk kembali.' };

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', user.user.id)
    .maybeSingle();

  if (!profile || profile.role !== 'owner' || profile.is_active === false) {
    return { success: false, error: 'Hanya owner yang dapat mengubah metode pembayaran.' };
  }

  const parsed = paymentConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || 'Konfigurasi pembayaran tidak valid.',
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const { methods } = parsed.data;

  const client = supabase as unknown as {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => {
        eq: (c: string, val: boolean) => Promise<{ error: { message: string } | null }>;
      };
    };
    rpc: (fn: string, args: Record<string, unknown>) => Promise<unknown>;
  };

  const { error } = await client
    .from('store_settings')
    .update({ payment_config: parsed.data as unknown as Json })
    .eq('singleton_guard', true);

  if (error) {
    return { success: false, error: mapDbError(error) };
  }

  try {
    await client.rpc('log_audit', {
      p_action: 'settings.payment_config',
      p_target_type: 'store_settings',
      p_target_id: null,
      p_details: {
        enabled: Object.entries(methods)
          .filter(([, v]) => v.enabled)
          .map(([k]) => k),
      } as unknown as Json,
    });
  } catch {
    // Non-blocking audit write
  }

  revalidatePath('/settings');
  revalidatePath('/pos');
  return { success: true, data: parsed.data };
}
