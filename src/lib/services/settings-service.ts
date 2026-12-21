import { createClient as createBrowserClient } from '../supabase/client.ts';
import type { Database } from '../../types/database.types.ts';
import type {
  StoreSettings,
  ReceiptConfig,
  UpdateBusinessProfilePayload,
  UpdateReceiptConfigPayload,
  UpdateOperationalPreferencesPayload,
} from '../../types/settings.ts';

type StoreSettingsRow = Database['public']['Tables']['store_settings']['Row'];
type StoreSettingsUpdate = Database['public']['Tables']['store_settings']['Update'];

export const DEFAULT_RECEIPT_CONFIG: ReceiptConfig = {
  show_logo: true,
  show_address: true,
  show_phone: true,
  show_cashier_name: true,
  show_customer_name: true,
  footer_message: 'Terima kasih atas pembelian Anda!\nDonat segar dibuat dengan bahan premium.',
  footer_note: 'Terminal Kasir POS • Puri Donuts',
  paper_size: '58mm',
};

/**
 * Normalizes raw database receipt_config JSON into strongly-typed ReceiptConfig.
 */
export function normalizeReceiptConfig(rawConfig: unknown): ReceiptConfig {
  if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
    return { ...DEFAULT_RECEIPT_CONFIG };
  }

  const c = rawConfig as Record<string, unknown>;

  return {
    show_logo: typeof c.show_logo === 'boolean' ? c.show_logo : DEFAULT_RECEIPT_CONFIG.show_logo,
    show_address: typeof c.show_address === 'boolean' ? c.show_address : DEFAULT_RECEIPT_CONFIG.show_address,
    show_phone: typeof c.show_phone === 'boolean' ? c.show_phone : DEFAULT_RECEIPT_CONFIG.show_phone,
    show_cashier_name:
      typeof c.show_cashier_name === 'boolean' ? c.show_cashier_name : DEFAULT_RECEIPT_CONFIG.show_cashier_name,
    show_customer_name:
      typeof c.show_customer_name === 'boolean' ? c.show_customer_name : DEFAULT_RECEIPT_CONFIG.show_customer_name,
    footer_message:
      typeof c.footer_message === 'string' ? c.footer_message : DEFAULT_RECEIPT_CONFIG.footer_message,
    footer_note: typeof c.footer_note === 'string' ? c.footer_note : DEFAULT_RECEIPT_CONFIG.footer_note,
    paper_size: c.paper_size === '80mm' ? '80mm' : '58mm',
  };
}

/**
 * Maps raw database store_settings row to frontend StoreSettings model.
 */
export function mapDatabaseStoreSettings(row: StoreSettingsRow): StoreSettings {
  return {
    id: row.id,
    singleton_guard: row.singleton_guard,
    store_name: row.store_name,
    tagline: row.tagline,
    logo_url: row.logo_url,
    address: row.address,
    phone: row.phone,
    whatsapp: row.whatsapp,
    email: row.email,
    website: row.website,
    receipt_config: normalizeReceiptConfig(row.receipt_config),
    default_tax_rate: Number(row.default_tax_rate) || 0,
    tax_enabled: Boolean(row.tax_enabled),
    currency_symbol: row.currency_symbol || 'Rp',
    timezone: row.timezone || 'Asia/Jakarta',
    loyalty_silver_min: Number(row.loyalty_silver_min) || 500000,
    loyalty_gold_min: Number(row.loyalty_gold_min) || 2000000,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * Fetches the singleton store settings.
 * Accepts an optional Supabase client (e.g. for Server Components or Server Actions).
 */
export async function getStoreSettings(
  customClient?: ReturnType<typeof createBrowserClient>
): Promise<StoreSettings> {
  const supabase = customClient || createBrowserClient();
  const { data, error } = await supabase
    .from('store_settings')
    .select('*')
    .eq('singleton_guard', true)
    .maybeSingle();

  if (error) {
    console.error('Gagal mengambil pengaturan toko dari Supabase:', error);
    throw new Error(error.message || 'Gagal mengambil pengaturan toko.');
  }

  if (!data) {
    // Fallback default in case seed row has not yet been inserted (no fictional contact/address data)
    return {
      id: 'default-store-settings',
      singleton_guard: true,
      store_name: 'Puri Donuts',
      tagline: 'Artisanal Handcrafted Bakery',
      logo_url: null,
      address: null,
      phone: null,
      whatsapp: null,
      email: null,
      website: null,
      receipt_config: { ...DEFAULT_RECEIPT_CONFIG },
      default_tax_rate: 0,
      tax_enabled: false,
      currency_symbol: 'Rp',
      timezone: 'Asia/Jakarta',
      loyalty_silver_min: 500000,
      loyalty_gold_min: 2000000,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }

  return mapDatabaseStoreSettings(data);
}

/**
 * Updates business profile fields.
 */
export async function updateBusinessProfile(
  payload: UpdateBusinessProfilePayload,
  customClient?: ReturnType<typeof createBrowserClient>
): Promise<StoreSettings> {
  const supabase = customClient || createBrowserClient();

  const updateData: StoreSettingsUpdate = {};
  if (payload.store_name !== undefined) updateData.store_name = payload.store_name.trim();
  if (payload.tagline !== undefined) updateData.tagline = payload.tagline ? payload.tagline.trim() : null;
  if (payload.logo_url !== undefined) updateData.logo_url = payload.logo_url ? payload.logo_url.trim() : null;
  if (payload.address !== undefined) updateData.address = payload.address ? payload.address.trim() : null;
  if (payload.phone !== undefined) updateData.phone = payload.phone ? payload.phone.trim() : null;
  if (payload.whatsapp !== undefined) updateData.whatsapp = payload.whatsapp ? payload.whatsapp.trim() : null;
  if (payload.email !== undefined) updateData.email = payload.email ? payload.email.trim() : null;
  if (payload.website !== undefined) updateData.website = payload.website ? payload.website.trim() : null;

  const { data, error } = await supabase
    .from('store_settings')
    .update(updateData)
    .eq('singleton_guard', true)
    .select()
    .single();

  if (error) {
    console.error('Gagal memperbarui profil bisnis di Supabase:', error);
    throw new Error(error.message || 'Gagal memperbarui profil bisnis.');
  }

  return mapDatabaseStoreSettings(data);
}

/**
 * Updates receipt configuration fields (merges with existing config).
 */
export async function updateReceiptConfig(
  payload: UpdateReceiptConfigPayload,
  customClient?: ReturnType<typeof createBrowserClient>
): Promise<StoreSettings> {
  const supabase = customClient || createBrowserClient();

  // Fetch current config to merge cleanly
  const current = await getStoreSettings(supabase);
  const mergedConfig: ReceiptConfig = {
    ...current.receipt_config,
    ...payload,
  };

  const { data, error } = await supabase
    .from('store_settings')
    .update({ receipt_config: mergedConfig as unknown as Database['public']['Tables']['store_settings']['Update']['receipt_config'] })
    .eq('singleton_guard', true)
    .select()
    .single();

  if (error) {
    console.error('Gagal memperbarui konfigurasi struk di Supabase:', error);
    throw new Error(error.message || 'Gagal memperbarui konfigurasi struk.');
  }

  return mapDatabaseStoreSettings(data);
}

/**
 * Updates operational preferences.
 */
export async function updateOperationalPreferences(
  payload: UpdateOperationalPreferencesPayload,
  customClient?: ReturnType<typeof createBrowserClient>
): Promise<StoreSettings> {
  const supabase = customClient || createBrowserClient();

  const updateData: StoreSettingsUpdate = {};
  if (payload.tax_enabled !== undefined) {
    updateData.tax_enabled = Boolean(payload.tax_enabled);
  }
  if (payload.default_tax_rate !== undefined) {
    if (payload.default_tax_rate < 0 || payload.default_tax_rate > 100) {
      throw new Error('Tarif pajak default harus berada dalam rentang 0% hingga 100%.');
    }
    updateData.default_tax_rate = payload.default_tax_rate;
  }
  if (payload.currency_symbol !== undefined) updateData.currency_symbol = payload.currency_symbol.trim();
  if (payload.timezone !== undefined) updateData.timezone = payload.timezone.trim();

  const { data, error } = await supabase
    .from('store_settings')
    .update(updateData)
    .eq('singleton_guard', true)
    .select()
    .single();

  if (error) {
    console.error('Gagal memperbarui preferensi operasional di Supabase:', error);
    throw new Error(error.message || 'Gagal memperbarui preferensi operasional.');
  }

  return mapDatabaseStoreSettings(data);
}
