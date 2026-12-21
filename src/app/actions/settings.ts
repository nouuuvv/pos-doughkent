'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth/server-user';
import { isOwner } from '@/lib/auth/roles';
import {
  getStoreSettings,
  updateBusinessProfile,
  updateOperationalPreferences,
  updateReceiptConfig,
} from '@/lib/services/settings-service';
import {
  validateBusinessProfilePayload,
  validateLoyaltyThresholdsPayload,
  validateOperationalPreferencesPayload,
  validateReceiptConfigPayload,
  type BusinessProfileFieldErrors,
  type LoyaltyThresholdsFieldErrors,
  type OperationalPreferencesFieldErrors,
  type ReceiptConfigFieldErrors,
} from '@/lib/services/settings-validator';
import type {
  StoreSettings,
  UpdateBusinessProfilePayload,
  UpdateOperationalPreferencesPayload,
  UpdateReceiptConfigPayload,
} from '@/types/settings';

export interface SettingsActionResult<T = StoreSettings, E = Record<string, string>> {
  success: boolean;
  data?: T;
  error?: string;
  fieldErrors?: E;
}

/**
 * Server Action untuk mengambil konfigurasi toko melalui Supabase SSR.
 * Dapat diakses oleh seluruh role terautentikasi (Owner, Manager, Cashier).
 */
export async function getStoreSettingsAction(): Promise<SettingsActionResult<StoreSettings>> {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return {
        success: false,
        error: 'Sesi Anda telah berakhir. Silakan login kembali.',
      };
    }

    const supabase = await createClient();
    const settings = await getStoreSettings(supabase);

    return {
      success: true,
      data: settings,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memuat konfigurasi toko.';
    return {
      success: false,
      error: message,
    };
  }
}

/**
 * Server Action untuk memperbarui profil bisnis pada tabel public.store_settings.
 * Hanya dapat dijalankan oleh Owner.
 */
export async function updateBusinessProfileAction(
  payload: UpdateBusinessProfilePayload
): Promise<SettingsActionResult<StoreSettings, BusinessProfileFieldErrors>> {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return {
        success: false,
        error: 'Sesi Anda telah berakhir. Silakan login kembali.',
      };
    }

    if (!isOwner(session.role)) {
      return {
        success: false,
        error: 'Akses ditolak. Hanya Owner yang memiliki izin untuk mengubah profil bisnis.',
      };
    }

    const validation = validateBusinessProfilePayload(payload);
    if (!validation.valid) {
      return {
        success: false,
        error: validation.errorMessage,
        fieldErrors: validation.fieldErrors,
      };
    }

    const supabase = await createClient();
    const updated = await updateBusinessProfile(validation.sanitized, supabase);

    revalidatePath('/settings');

    return {
      success: true,
      data: updated,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan profil bisnis.';
    return {
      success: false,
      error: message,
    };
  }
}

/**
 * Server Action untuk memperbarui preferensi operasional pada tabel public.store_settings.
 * Hanya dapat dijalankan oleh Owner.
 */
export async function updateOperationalPreferencesAction(
  payload: UpdateOperationalPreferencesPayload
): Promise<SettingsActionResult<StoreSettings, OperationalPreferencesFieldErrors>> {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return {
        success: false,
        error: 'Sesi Anda telah berakhir. Silakan login kembali.',
      };
    }

    if (!isOwner(session.role)) {
      return {
        success: false,
        error: 'Akses ditolak. Hanya Owner yang memiliki izin untuk mengubah preferensi operasional.',
      };
    }

    const validation = validateOperationalPreferencesPayload(payload);
    if (!validation.valid) {
      return {
        success: false,
        error: validation.errorMessage,
        fieldErrors: validation.fieldErrors,
      };
    }

    const supabase = await createClient();
    const current = await getStoreSettings(supabase);
    const updated = await updateOperationalPreferences(validation.sanitized, supabase);

    await (
      supabase as unknown as {
        from: (t: string) => { insert: (v: unknown) => Promise<unknown> };
      }
    )
      .from('audit_logs')
      .insert({
        actor_id: session.user.id,
        actor_name: session.displayName,
        action: 'store_settings.operational_preferences_updated',
        target_type: 'store_settings',
        target_id: current.id,
        details: {
          old: {
            tax_enabled: Boolean(current.tax_enabled),
            default_tax_rate: current.default_tax_rate,
          },
          new: {
            tax_enabled: Boolean(updated.tax_enabled),
            default_tax_rate: updated.default_tax_rate,
          },
        },
      });

    revalidatePath('/', 'layout');
    revalidatePath('/settings');
    revalidatePath('/pos');

    return {
      success: true,
      data: updated,
    };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Terjadi kesalahan saat menyimpan preferensi operasional.';
    return {
      success: false,
      error: message,
    };
  }
}

/**
 * Server Action untuk memperbarui konfigurasi struk (receipt_config) pada tabel public.store_settings.
 * Hanya dapat dijalankan oleh Owner.
 */
export async function updateReceiptConfigAction(
  payload: UpdateReceiptConfigPayload
): Promise<SettingsActionResult<StoreSettings, ReceiptConfigFieldErrors>> {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return {
        success: false,
        error: 'Sesi Anda telah berakhir. Silakan login kembali.',
      };
    }

    if (!isOwner(session.role)) {
      return {
        success: false,
        error: 'Akses ditolak. Hanya Owner yang memiliki izin untuk mengubah konfigurasi struk.',
      };
    }

    const validation = validateReceiptConfigPayload(payload);
    if (!validation.valid) {
      return {
        success: false,
        error: validation.errorMessage,
        fieldErrors: validation.fieldErrors,
      };
    }

    const supabase = await createClient();
    const updated = await updateReceiptConfig(validation.sanitized, supabase);

    revalidatePath('/settings');

    return {
      success: true,
      data: updated,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan konfigurasi struk.';
    return {
      success: false,
      error: message,
    };
  }
}

export async function updateLoyaltyThresholdsAction(payload: {
  loyalty_silver_min: number;
  loyalty_gold_min: number;
}): Promise<SettingsActionResult<StoreSettings, LoyaltyThresholdsFieldErrors>> {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return {
        success: false,
        error: 'Sesi Anda telah berakhir. Silakan login kembali.',
      };
    }

    if (!isOwner(session.role)) {
      return {
        success: false,
        error: 'Hanya Owner yang dapat mengubah batas tier loyalitas.',
      };
    }

    const validation = validateLoyaltyThresholdsPayload(payload);
    if (!validation.valid || !validation.sanitized) {
      return {
        success: false,
        error: validation.errorMessage,
        fieldErrors: validation.fieldErrors,
      };
    }

    const supabase = await createClient();
    const current = await getStoreSettings(supabase);

    const { data, error } = await supabase
      .from('store_settings')
      .update({
        loyalty_silver_min: validation.sanitized.loyalty_silver_min,
        loyalty_gold_min: validation.sanitized.loyalty_gold_min,
      })
      .eq('singleton_guard', true)
      .select('*')
      .single();

    if (error || !data) {
      return {
        success: false,
        error: error?.message || 'Gagal menyimpan batas tier loyalitas.',
      };
    }

    await (
      supabase as unknown as {
        from: (t: string) => { insert: (v: unknown) => Promise<unknown> };
      }
    )
      .from('audit_logs')
      .insert({
        actor_id: session.user.id,
        actor_name: session.displayName,
        action: 'settings.loyalty_thresholds',
        target_type: 'store_settings',
        target_id: current.id,
        details: {
          old: {
            loyalty_silver_min: current.loyalty_silver_min,
            loyalty_gold_min: current.loyalty_gold_min,
          },
          new: validation.sanitized,
        },
      });

    revalidatePath('/settings');
    revalidatePath('/customers');
    revalidatePath('/pos');

    return {
      success: true,
      data: {
        ...current,
        loyalty_silver_min: Number(data.loyalty_silver_min),
        loyalty_gold_min: Number(data.loyalty_gold_min),
        updated_at: data.updated_at,
      },
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan batas tier loyalitas.';
    return {
      success: false,
      error: message,
    };
  }
}

export async function previewLoyaltyThresholdImpactAction(payload: {
  loyalty_silver_min: number;
  loyalty_gold_min: number;
}): Promise<
  SettingsActionResult<
    { movedUp: number; movedDown: number; unchanged: number; total: number },
    LoyaltyThresholdsFieldErrors
  >
> {
  try {
    const session = await getCurrentUser();
    if (!session) {
      return { success: false, error: 'Sesi Anda telah berakhir. Silakan login kembali.' };
    }
    if (!isOwner(session.role)) {
      return { success: false, error: 'Hanya Owner yang dapat mengubah batas tier loyalitas.' };
    }

    const validation = validateLoyaltyThresholdsPayload(payload);
    if (!validation.valid || !validation.sanitized) {
      return {
        success: false,
        error: validation.errorMessage,
        fieldErrors: validation.fieldErrors,
      };
    }

    const supabase = await createClient();
    const current = await getStoreSettings(supabase);
    const { data: rows, error } = await (
      supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => Promise<{ data: { total_spend: number | null }[] | null; error: { message?: string } | null }>;
        };
      }
    )
      .from('customers')
      .select('total_spend');
    if (error) {
      return { success: false, error: error.message || 'Gagal menghitung dampak perubahan tier.' };
    }

    const { countLoyaltyThresholdImpact } = await import('@/lib/loyalty');
    const impact = countLoyaltyThresholdImpact(
      (rows ?? []).map((r) => Number(r.total_spend) || 0),
      {
        silverMin: current.loyalty_silver_min,
        goldMin: current.loyalty_gold_min,
      },
      {
        silverMin: validation.sanitized.loyalty_silver_min,
        goldMin: validation.sanitized.loyalty_gold_min,
      }
    );

    return { success: true, data: impact };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Gagal menghitung dampak perubahan tier.',
    };
  }
}
