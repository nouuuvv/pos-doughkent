import 'server-only';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

let adminClient: ReturnType<typeof createSupabaseClient<Database>> | null = null;

/**
 * Membuat atau mengembalikan singleton Supabase Client dengan wewenang service_role.
 *
 * PERINGATAN KEAMANAN:
 * - Dilindungi secara eksplisit oleh marker 'server-only'.
 * - Klien ini HANYA boleh dieksekusi di lingkungan server-side (Node.js runtime / Route Handler).
 * - Kunci service_role membypass seluruh kebijakan Row Level Security (RLS).
 * - Jangan pernah mengekspor atau memanggil fungsi ini dari client-side component.
 * - Digunakan khusus untuk mengeksekusi RPC berizin service_role seperti public.get_finance_revenue_batch.
 */
export function getAdminClient() {
  if (adminClient) return adminClient;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Kredensial Supabase service_role belum dikonfigurasi. Pastikan NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY telah diatur di environment variable server.'
    );
  }

  adminClient = createSupabaseClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return adminClient;
}

/**
 * Helper untuk mereset client (berguna untuk pengujian unit/integrasi).
 */
export function resetAdminClientForTesting() {
  adminClient = null;
}
