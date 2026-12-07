import * as fs from 'node:fs';
import * as path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Loads key=value pairs from `.env.test.local` (git-ignored) into process.env
 * without overwriting already-set environment variables.
 */
export function loadTestEnv(cwd = process.cwd()): void {
  const envPath = path.join(cwd, '.env.test.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

export function extractSupabaseProjectRef(supabaseUrl: string | undefined): string | null {
  if (!supabaseUrl) return null;
  try {
    const host = new URL(supabaseUrl).hostname;
    const ref = host.split('.')[0];
    return ref && ref.length >= 10 ? ref : null;
  } catch {
    return null;
  }
}

/**
 * Database Safety Guard:
 * Aborts immediately unless `E2E_ALLOW_DB=1` is set AND the Supabase project ref
 * in `NEXT_PUBLIC_SUPABASE_URL` is explicitly listed in `E2E_PROJECT_REF_ALLOWLIST`.
 */
export function assertSafeE2eDatabase(env: NodeJS.ProcessEnv = process.env): {
  supabaseUrl: string;
  projectRef: string;
} {
  if (env.E2E_ALLOW_DB !== '1') {
    throw new Error(
      '[DB-GUARD] Refusing to touch database: set E2E_ALLOW_DB=1 in .env.test.local or your shell.'
    );
  }

  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const projectRef = extractSupabaseProjectRef(supabaseUrl);
  if (!supabaseUrl || !projectRef) {
    throw new Error(
      '[DB-GUARD] Invalid or missing NEXT_PUBLIC_SUPABASE_URL; cannot determine Supabase project ref.'
    );
  }

  const allowlist = (env.E2E_PROJECT_REF_ALLOWLIST ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (allowlist.length === 0 || !allowlist.includes(projectRef)) {
    throw new Error(
      `[DB-GUARD] Refusing to run against Supabase project "${projectRef}". ` +
        `Add "${projectRef}" to E2E_PROJECT_REF_ALLOWLIST in .env.test.local.`
    );
  }

  return { supabaseUrl, projectRef };
}

export function createE2eRunPrefix(): string {
  return `e2e-${Date.now()}`;
}

export function createAdminClient(): SupabaseClient {
  loadTestEnv();
  const { supabaseUrl } = assertSafeE2eDatabase();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    throw new Error('[DB-GUARD] Missing SUPABASE_SERVICE_ROLE_KEY for admin client.');
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Cleanup strategy for E2E test orders:
 * `check_order_update_columns()` only blocks UPDATEs on protected financial columns,
 * whereas `DELETE` via the `service_role` admin client is permitted (RLS bypassed)
 * and cascades `order_items` / `payments` cleanly. We delete only rows whose
 * `idempotency_key` or `notes` match the unique `e2e-<timestamp>` run prefix,
 * leaving all real store data untouched.
 */
export async function cleanupE2eOrders(
  admin: SupabaseClient,
  runPrefix: string
): Promise<number> {
  if (!runPrefix.startsWith('e2e-')) {
    throw new Error(`[DB-GUARD] Refusing cleanup with non-e2e prefix: ${runPrefix}`);
  }
  const { data: orders, error: findErr } = await admin
    .from('orders')
    .select('id')
    .or(`idempotency_key.ilike.${runPrefix}%,notes.ilike.%${runPrefix}%`);
  if (findErr) throw findErr;
  const ids = (orders ?? []).map((o) => o.id as string);
  if (ids.length === 0) return 0;

  await admin.from('payments').delete().in('order_id', ids);
  await admin.from('order_items').delete().in('order_id', ids);
  const { error: delErr } = await admin.from('orders').delete().in('id', ids);
  if (delErr) throw delErr;
  return ids.length;
}
