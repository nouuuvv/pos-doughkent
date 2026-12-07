'use server';

import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth/server-user';
import { createClient } from '@/lib/supabase/server';
import { whatsappTemplatesSchema } from '@/lib/whatsapp/template';
import { mapDbError } from '@/lib/db-errors';
import type { StoreSettings, WhatsAppTemplates } from '@/types/settings';

export async function updateWhatsAppTemplatesAction(input: {
  templates: WhatsAppTemplates;
  whatsappIncludeLink: boolean;
}): Promise<{ success: boolean; data?: StoreSettings; error?: string }> {
  const session = await getCurrentUser();
  if (!session || session.role !== 'owner') {
    return { success: false, error: 'Hanya pemilik toko yang dapat mengubah template WhatsApp.' };
  }

  const parsed = whatsappTemplatesSchema.safeParse(input.templates);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || 'Periksa kembali isi template WhatsApp.',
    };
  }

  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;

  const { data: current, error: readErr } = await db
    .from('store_settings')
    .select('id, receipt_config')
    .limit(1)
    .single();

  if (readErr || !current) {
    return { success: false, error: readErr ? mapDbError(readErr) : 'Pengaturan toko tidak ditemukan.' };
  }

  const nextReceiptConfig = {
    ...(current.receipt_config ?? {}),
    whatsapp_include_link: input.whatsappIncludeLink,
  };

  const { data: updated, error: updErr } = await db
    .from('store_settings')
    .update({
      whatsapp_templates: parsed.data,
      receipt_config: nextReceiptConfig,
      updated_at: new Date().toISOString(),
    })
    .eq('id', current.id)
    .select('*')
    .single();

  if (updErr) {
    return { success: false, error: mapDbError(updErr) };
  }

  await db.rpc('log_audit', {
    p_action: 'settings.whatsapp_templates',
    p_target_type: 'store_settings',
    p_target_id: current.id,
    p_details: { greet_count: parsed.data.greet.length },
  });

  revalidatePath('/settings');
  revalidatePath('/customers');
  revalidatePath('/pos');

  return { success: true, data: updated as StoreSettings };
}
