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
  validateOperationalPreferencesPayload,
  validateReceiptConfigPayload,
  type BusinessProfileFieldErrors,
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
    const updated = await updateOperationalPreferences(validation.sanitized, supabase);

    revalidatePath('/settings');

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
