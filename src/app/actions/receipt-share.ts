'use server';

import { getCurrentUser } from '@/lib/auth/server-user';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { mapDbError } from '@/lib/db-errors';

function resolvePublicAppUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) {
    if (process.env.NODE_ENV === 'development') {
      console.info(
        '[receipt-share] NEXT_PUBLIC_APP_URL belum diatur; tautan struk digital dilewati.'
      );
    }
    return null;
  }
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') {
      if (process.env.NODE_ENV === 'development') {
        console.info(
          '[receipt-share] NEXT_PUBLIC_APP_URL mengarah ke localhost; tautan struk dilewati agar tidak mengirim link lokal ke pelanggan.'
        );
      }
      return null;
    }
    return raw.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export async function createReceiptShareAction(orderId: string): Promise<{
  success: boolean;
  token?: string;
  url: string | null;
  error?: string;
}> {
  const session = await getCurrentUser();
  if (!session) {
    return { success: false, url: null, error: 'Sesi tidak valid. Silakan masuk kembali.' };
  }

  // Verify the caller can read this order through their own RLS-protected client
  const supabase = await createClient();
  const { data: order, error: readErr } = await supabase
    .from('orders')
    .select('id')
    .eq('id', orderId)
    .maybeSingle();

  if (readErr) {
    return { success: false, url: null, error: mapDbError(readErr) };
  }
  if (!order) {
    return { success: false, url: null, error: 'Transaksi tidak ditemukan.' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminAny = getAdminClient() as any;
  const { data: token, error: rpcErr } = await adminAny.rpc('create_receipt_share', {
    p_order_id: orderId,
    p_created_by: session.user.id,
  });

  if (rpcErr || typeof token !== 'string') {
    return {
      success: false,
      url: null,
      error: rpcErr ? mapDbError(rpcErr) : 'Gagal membuat tautan struk.',
    };
  }

  const baseUrl = resolvePublicAppUrl();
  return {
    success: true,
    token,
    url: baseUrl ? `${baseUrl}/r/${token}` : null,
  };
}
