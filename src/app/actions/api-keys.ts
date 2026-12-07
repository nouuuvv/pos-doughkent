'use server';

import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { generateApiKey } from '@/lib/finance-integration/api-keys';
import {
  createApiKeySchema,
  parseIpAllowlist,
  rotateApiKeySchema,
  updateApiKeySchema,
} from '@/lib/validation/api-keys';

export interface ApiKeyRow {
  id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
  expires_at: string | null;
  ip_allowlist: string[] | null;
  rate_limit_per_min: number;
  created_at: string;
  last_used_at: string | null;
  last_used_ip: string | null;
  request_count: number;
  revoked_at: string | null;
}

export interface ApiKeyRequestLogRow {
  id: string;
  key_id: string | null;
  at: string;
  path: string;
  status_code: number;
  error_code: string | null;
  ip: string | null;
  duration_ms: number;
  request_id: string;
}

async function requireOwner(): Promise<{ actorId: string } | { error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Sesi tidak valid. Silakan masuk kembali.' };

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', user.id)
    .single();

  if (!profile || profile.role !== 'owner' || profile.is_active === false) {
    return { error: 'Hanya Owner yang dapat mengelola integrasi API.' };
  }
  return { actorId: user.id };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getAdminAny(): { from: (table: string) => any } {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return getAdminClient() as any;
}

async function writeAudit(
  actorId: string,
  action: string,
  targetId: string | null,
  details: Record<string, unknown>
) {
  await getAdminAny().from('audit_logs').insert({
    actor_id: actorId,
    action,
    target_type: 'api_key',
    target_id: targetId,
    details,
  });
}

export async function getIntegrationsOverviewAction() {
  const auth = await requireOwner();
  if ('error' in auth) return { success: false as const, error: auth.error };

  const admin = getAdminAny();
  const [{ data: keys }, { data: logs }, { data: settings }] = await Promise.all([
    admin
      .from('api_keys')
      .select(
        'id, name, key_prefix, scopes, status, expires_at, ip_allowlist, rate_limit_per_min, created_at, last_used_at, last_used_ip, request_count, revoked_at'
      )
      .order('created_at', { ascending: false }),
    admin
      .from('api_key_requests')
      .select('id, key_id, at, path, status_code, error_code, ip, duration_ms, request_id')
      .order('at', { ascending: false })
      .limit(50),
    admin
      .from('store_settings')
      .select('integration_legacy_key_enabled')
      .limit(1)
      .maybeSingle(),
  ]);

  return {
    success: true as const,
    data: {
      keys: (keys ?? []) as ApiKeyRow[],
      logs: (logs ?? []) as ApiKeyRequestLogRow[],
      legacyKeyEnabled: settings?.integration_legacy_key_enabled !== false,
      legacyEnvConfigured: Boolean(
        process.env.FINANCE_INTEGRATION_API_KEY || process.env.FINANCE_INTEGRATION_API_KEY_PREVIOUS
      ),
    },
  };
}

export async function createApiKeyAction(raw: unknown) {
  const auth = await requireOwner();
  if ('error' in auth) return { success: false as const, error: auth.error };

  const parsed = createApiKeySchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message || 'Input tidak valid.' };
  }

  const { plaintext, prefix, hash } = generateApiKey();
  const expiresAt = parsed.data.expiryDays
    ? new Date(Date.now() + parsed.data.expiryDays * 86_400_000).toISOString()
    : null;

  const admin = getAdminAny();
  const { data, error } = await admin
    .from('api_keys')
    .insert({
      name: parsed.data.name,
      key_prefix: prefix,
      key_hash: hash,
      scopes: parsed.data.scopes,
      expires_at: expiresAt,
      ip_allowlist: parseIpAllowlist(parsed.data.ipAllowlistRaw),
      rate_limit_per_min: parsed.data.rateLimitPerMin,
      created_by: auth.actorId,
    })
    .select(
      'id, name, key_prefix, scopes, status, expires_at, ip_allowlist, rate_limit_per_min, created_at, last_used_at, last_used_ip, request_count, revoked_at'
    )
    .single();

  if (error || !data) {
    return { success: false as const, error: 'Gagal membuat kunci API.' };
  }

  await writeAudit(auth.actorId, 'api_key_created', data.id, {
    key_name: data.name,
    key_prefix: prefix,
    scopes: parsed.data.scopes,
  });

  return {
    success: true as const,
    data: { key: data as ApiKeyRow, plaintext },
  };
}

export async function updateApiKeyAction(raw: unknown) {
  const auth = await requireOwner();
  if ('error' in auth) return { success: false as const, error: auth.error };

  const parsed = updateApiKeySchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message || 'Input tidak valid.' };
  }

  const expiresAt = parsed.data.expiryDays
    ? new Date(Date.now() + parsed.data.expiryDays * 86_400_000).toISOString()
    : null;

  const admin = getAdminAny();
  const { data, error } = await admin
    .from('api_keys')
    .update({
      name: parsed.data.name,
      scopes: parsed.data.scopes,
      expires_at: expiresAt,
      ip_allowlist: parseIpAllowlist(parsed.data.ipAllowlistRaw),
      rate_limit_per_min: parsed.data.rateLimitPerMin,
    })
    .eq('id', parsed.data.id)
    .select('id, name')
    .single();

  if (error || !data) return { success: false as const, error: 'Gagal memperbarui kunci API.' };

  await writeAudit(auth.actorId, 'api_key_updated', data.id, { key_name: data.name });
  return { success: true as const };
}

export async function suspendApiKeyAction(id: string) {
  const auth = await requireOwner();
  if ('error' in auth) return { success: false as const, error: auth.error };

  const admin = getAdminAny();
  const { data, error } = await admin
    .from('api_keys')
    .update({ status: 'SUSPENDED' })
    .eq('id', id)
    .eq('status', 'ACTIVE')
    .select('id, name')
    .single();

  if (error || !data) return { success: false as const, error: 'Gagal mengunci kunci API.' };
  await writeAudit(auth.actorId, 'api_key_suspended', data.id, { key_name: data.name });
  return { success: true as const };
}

export async function activateApiKeyAction(id: string) {
  const auth = await requireOwner();
  if ('error' in auth) return { success: false as const, error: auth.error };

  const admin = getAdminAny();
  const { data, error } = await admin
    .from('api_keys')
    .update({ status: 'ACTIVE' })
    .eq('id', id)
    .eq('status', 'SUSPENDED')
    .select('id, name')
    .single();

  if (error || !data) return { success: false as const, error: 'Gagal mengaktifkan kunci API.' };
  await writeAudit(auth.actorId, 'api_key_activated', data.id, { key_name: data.name });
  return { success: true as const };
}

export async function revokeApiKeyAction(id: string) {
  const auth = await requireOwner();
  if ('error' in auth) return { success: false as const, error: auth.error };

  const admin = getAdminAny();
  const { data, error } = await admin
    .from('api_keys')
    .update({ status: 'REVOKED', revoked_at: new Date().toISOString() })
    .eq('id', id)
    .neq('status', 'REVOKED')
    .select('id, name')
    .single();

  if (error || !data) return { success: false as const, error: 'Gagal mencabut kunci API.' };
  await writeAudit(auth.actorId, 'api_key_revoked', data.id, { key_name: data.name });
  return { success: true as const };
}

export async function rotateApiKeyAction(raw: unknown) {
  const auth = await requireOwner();
  if ('error' in auth) return { success: false as const, error: auth.error };

  const parsed = rotateApiKeySchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0]?.message || 'Input tidak valid.' };
  }

  const admin = getAdminAny();
  const { data: oldKey } = await admin
    .from('api_keys')
    .select('*')
    .eq('id', parsed.data.id)
    .single();

  if (!oldKey || oldKey.status === 'REVOKED') {
    return { success: false as const, error: 'Kunci tidak ditemukan atau sudah dicabut.' };
  }

  const { plaintext, prefix, hash } = generateApiKey();
  const graceExpiry = new Date(Date.now() + parsed.data.graceHours * 3_600_000).toISOString();

  const { data: newKey, error: insErr } = await admin
    .from('api_keys')
    .insert({
      name: oldKey.name,
      key_prefix: prefix,
      key_hash: hash,
      scopes: oldKey.scopes,
      expires_at: oldKey.expires_at,
      ip_allowlist: oldKey.ip_allowlist,
      rate_limit_per_min: oldKey.rate_limit_per_min,
      created_by: auth.actorId,
      rotated_from: oldKey.id,
    })
    .select(
      'id, name, key_prefix, scopes, status, expires_at, ip_allowlist, rate_limit_per_min, created_at, last_used_at, last_used_ip, request_count, revoked_at'
    )
    .single();

  if (insErr || !newKey) return { success: false as const, error: 'Gagal memutar kunci API.' };

  await admin
    .from('api_keys')
    .update({ expires_at: graceExpiry })
    .eq('id', oldKey.id);

  await writeAudit(auth.actorId, 'api_key_rotated', newKey.id, {
    key_name: newKey.name,
    old_key_id: oldKey.id,
    grace_hours: parsed.data.graceHours,
  });

  return { success: true as const, data: { key: newKey as ApiKeyRow, plaintext } };
}

export async function setLegacyKeyEnabledAction(enabled: boolean) {
  const auth = await requireOwner();
  if ('error' in auth) return { success: false as const, error: auth.error };

  const admin = getAdminAny();
  const { error } = await admin
    .from('store_settings')
    .update({ integration_legacy_key_enabled: enabled })
    .eq('singleton_guard', true);

  if (error) return { success: false as const, error: 'Gagal mengubah status kunci lama.' };

  await writeAudit(auth.actorId, 'api_legacy_key_toggled', null, { enabled });
  return { success: true as const };
}
