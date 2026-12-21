import type {
  UpdateBusinessProfilePayload,
  UpdateOperationalPreferencesPayload,
  UpdateReceiptConfigPayload,
} from '@/types/settings';

export type BusinessProfileFieldErrors = Partial<
  Record<keyof UpdateBusinessProfilePayload, string>
>;

export interface BusinessProfileValidationResult {
  valid: boolean;
  sanitized: UpdateBusinessProfilePayload;
  fieldErrors: BusinessProfileFieldErrors;
  errorMessage?: string;
}

export type OperationalPreferencesFieldErrors = Partial<
  Record<keyof UpdateOperationalPreferencesPayload, string>
>;

export interface OperationalPreferencesValidationResult {
  valid: boolean;
  sanitized: UpdateOperationalPreferencesPayload;
  fieldErrors: OperationalPreferencesFieldErrors;
  errorMessage?: string;
}

export type ReceiptConfigFieldErrors = Partial<Record<keyof UpdateReceiptConfigPayload, string>>;

export interface ReceiptConfigValidationResult {
  valid: boolean;
  sanitized: UpdateReceiptConfigPayload;
  fieldErrors: ReceiptConfigFieldErrors;
  errorMessage?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9+\-\s()]{5,30}$/;
const ALLOWED_TIMEZONES = new Set([
  'Asia/Jakarta',
  'Asia/Makassar',
  'Asia/Jayapura',
  'UTC',
]);

function normalizeOptionalString(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Memvalidasi dan menormalisasi payload pembaruan Business Profile di sisi server.
 */
export function validateBusinessProfilePayload(
  payload: UpdateBusinessProfilePayload
): BusinessProfileValidationResult {
  const fieldErrors: BusinessProfileFieldErrors = {};
  const sanitized: UpdateBusinessProfilePayload = {};

  if (payload.store_name !== undefined) {
    const storeName = (payload.store_name ?? '').trim();
    if (!storeName) {
      fieldErrors.store_name = 'Nama toko wajib diisi.';
    } else if (storeName.length > 100) {
      fieldErrors.store_name = 'Nama toko maksimal 100 karakter.';
    } else {
      sanitized.store_name = storeName;
    }
  }

  if (payload.tagline !== undefined) {
    const tagline = normalizeOptionalString(payload.tagline);
    if (tagline && tagline.length > 150) {
      fieldErrors.tagline = 'Tagline maksimal 150 karakter.';
    } else {
      sanitized.tagline = tagline ?? null;
    }
  }

  if (payload.logo_url !== undefined) {
    const logoUrl = normalizeOptionalString(payload.logo_url);
    if (logoUrl) {
      if (logoUrl.length > 500) {
        fieldErrors.logo_url = 'URL logo maksimal 500 karakter.';
      } else if (!isValidHttpUrl(logoUrl)) {
        fieldErrors.logo_url = 'URL logo harus diawali dengan http:// atau https://.';
      } else {
        sanitized.logo_url = logoUrl;
      }
    } else {
      sanitized.logo_url = null;
    }
  }

  if (payload.address !== undefined) {
    const address = normalizeOptionalString(payload.address);
    if (address && address.length > 300) {
      fieldErrors.address = 'Alamat maksimal 300 karakter.';
    } else {
      sanitized.address = address ?? null;
    }
  }

  if (payload.phone !== undefined) {
    const phone = normalizeOptionalString(payload.phone);
    if (phone && !PHONE_REGEX.test(phone)) {
      fieldErrors.phone = 'Format nomor telepon tidak valid (5-30 karakter, angka/+/spasi/-).';
    } else {
      sanitized.phone = phone ?? null;
    }
  }

  if (payload.whatsapp !== undefined) {
    const whatsapp = normalizeOptionalString(payload.whatsapp);
    if (whatsapp && !PHONE_REGEX.test(whatsapp)) {
      fieldErrors.whatsapp = 'Format nomor WhatsApp tidak valid (5-30 karakter, angka/+/spasi/-).';
    } else {
      sanitized.whatsapp = whatsapp ?? null;
    }
  }

  if (payload.email !== undefined) {
    const email = normalizeOptionalString(payload.email);
    if (email) {
      if (email.length > 100) {
        fieldErrors.email = 'Email maksimal 100 karakter.';
      } else if (!EMAIL_REGEX.test(email)) {
        fieldErrors.email = 'Format email tidak valid.';
      } else {
        sanitized.email = email;
      }
    } else {
      sanitized.email = null;
    }
  }

  if (payload.website !== undefined) {
    const website = normalizeOptionalString(payload.website);
    if (website) {
      if (website.length > 150) {
        fieldErrors.website = 'URL website maksimal 150 karakter.';
      } else if (!isValidHttpUrl(website)) {
        fieldErrors.website = 'Website harus berupa URL valid (diawali http:// atau https://).';
      } else {
        sanitized.website = website;
      }
    } else {
      sanitized.website = null;
    }
  }

  const hasErrors = Object.keys(fieldErrors).length > 0;
  return {
    valid: !hasErrors,
    sanitized,
    fieldErrors,
    errorMessage: hasErrors ? 'Periksa kembali input profil bisnis yang ditandai.' : undefined,
  };
}

/**
 * Memvalidasi dan menormalisasi payload Preferensi Operasional di sisi server.
 */
export function validateOperationalPreferencesPayload(
  payload: UpdateOperationalPreferencesPayload
): OperationalPreferencesValidationResult {
  const fieldErrors: OperationalPreferencesFieldErrors = {};
  const sanitized: UpdateOperationalPreferencesPayload = {};

  if (payload.tax_enabled !== undefined) {
    sanitized.tax_enabled = Boolean(payload.tax_enabled);
  }

  if (payload.default_tax_rate !== undefined) {
    const rate = Number(payload.default_tax_rate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      fieldErrors.default_tax_rate = 'Tarif pajak default harus antara 0% hingga 100%.';
    } else {
      sanitized.default_tax_rate = Math.round(rate * 100) / 100;
    }
  }

  if (payload.currency_symbol !== undefined) {
    const symbol = (payload.currency_symbol ?? '').trim();
    if (!symbol) {
      fieldErrors.currency_symbol = 'Simbol mata uang wajib diisi.';
    } else if (symbol.length > 10) {
      fieldErrors.currency_symbol = 'Simbol mata uang maksimal 10 karakter.';
    } else {
      sanitized.currency_symbol = symbol;
    }
  }

  if (payload.timezone !== undefined) {
    const tz = (payload.timezone ?? '').trim();
    if (!tz || !ALLOWED_TIMEZONES.has(tz)) {
      fieldErrors.timezone = 'Zona waktu tidak valid.';
    } else {
      sanitized.timezone = tz;
    }
  }

  const hasErrors = Object.keys(fieldErrors).length > 0;
  return {
    valid: !hasErrors,
    sanitized,
    fieldErrors,
    errorMessage: hasErrors ? 'Periksa kembali preferensi operasional yang ditandai.' : undefined,
  };
}

/**
 * Memvalidasi dan menormalisasi payload Konfigurasi Struk di sisi server.
 */
export function validateReceiptConfigPayload(
  payload: UpdateReceiptConfigPayload
): ReceiptConfigValidationResult {
  const fieldErrors: ReceiptConfigFieldErrors = {};
  const sanitized: UpdateReceiptConfigPayload = {};

  if (payload.show_logo !== undefined) sanitized.show_logo = Boolean(payload.show_logo);
  if (payload.show_address !== undefined) sanitized.show_address = Boolean(payload.show_address);
  if (payload.show_phone !== undefined) sanitized.show_phone = Boolean(payload.show_phone);
  if (payload.show_cashier_name !== undefined) {
    sanitized.show_cashier_name = Boolean(payload.show_cashier_name);
  }
  if (payload.show_customer_name !== undefined) {
    sanitized.show_customer_name = Boolean(payload.show_customer_name);
  }

  if (payload.paper_size !== undefined) {
    if (payload.paper_size !== '58mm' && payload.paper_size !== '80mm') {
      fieldErrors.paper_size = 'Ukuran kertas harus 58mm atau 80mm.';
    } else {
      sanitized.paper_size = payload.paper_size;
    }
  }

  if (payload.footer_message !== undefined) {
    const msg = (payload.footer_message ?? '').trim();
    if (msg.length > 300) {
      fieldErrors.footer_message = 'Pesan footer struk maksimal 300 karakter.';
    } else {
      sanitized.footer_message = msg;
    }
  }

  if (payload.footer_note !== undefined) {
    const note = (payload.footer_note ?? '').trim();
    if (note.length > 150) {
      fieldErrors.footer_note = 'Catatan kaki struk maksimal 150 karakter.';
    } else {
      sanitized.footer_note = note;
    }
  }

  const hasErrors = Object.keys(fieldErrors).length > 0;
  return {
    valid: !hasErrors,
    sanitized,
    fieldErrors,
    errorMessage: hasErrors ? 'Periksa kembali konfigurasi struk yang ditandai.' : undefined,
  };
}

export const USERNAME_REGEX = /^[a-z0-9._]{3,20}$/;

export function validateUsername(raw: string | null | undefined): {
  valid: boolean;
  error?: string;
  data?: string | null;
} {
  if (raw === null || raw === undefined || raw.trim() === '') {
    return { valid: true, data: null };
  }
  const normalized = raw.trim().toLowerCase();
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      error: 'Username harus 3–20 karakter huruf kecil, angka, titik, atau garis bawah.',
    };
  }
  return { valid: true, data: normalized };
}

export function validatePaymentConfig(raw: unknown): {
  valid: boolean;
  error?: string;
  data?: import('@/types/settings').PaymentConfig;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Konfigurasi pembayaran tidak valid.' };
  }
  const methods = (raw as { methods?: Record<string, unknown> }).methods;
  if (!methods || typeof methods !== 'object') {
    return { valid: false, error: 'Daftar metode pembayaran wajib ada.' };
  }
  const required = ['TUNAI', 'QRIS', 'TRANSFER', 'LAINNYA'] as const;
  for (const key of required) {
    const entry = methods[key] as { enabled?: unknown } | undefined;
    if (!entry || typeof entry.enabled !== 'boolean') {
      return { valid: false, error: `Status metode ${key} harus berupa boolean.` };
    }
  }
  const qris = methods.QRIS as { enabled: boolean; qris_image_url?: unknown; merchant_name?: unknown };
  const transfer = methods.TRANSFER as { enabled: boolean; accounts?: unknown };
  const accounts = Array.isArray(transfer.accounts) ? transfer.accounts : [];
  for (const acc of accounts) {
    const a = acc as Record<string, unknown>;
    if (
      typeof a?.bank_name !== 'string' ||
      !a.bank_name.trim() ||
      typeof a?.account_number !== 'string' ||
      !a.account_number.trim() ||
      typeof a?.account_holder !== 'string' ||
      !a.account_holder.trim()
    ) {
      return { valid: false, error: 'Setiap rekening transfer wajib memiliki nama bank, nomor, dan atas nama.' };
    }
  }
  return {
    valid: true,
    data: {
      methods: {
        TUNAI: { enabled: (methods.TUNAI as { enabled: boolean }).enabled },
        QRIS: {
          enabled: qris.enabled,
          qris_image_url: typeof qris.qris_image_url === 'string' && qris.qris_image_url.trim() ? qris.qris_image_url.trim() : null,
          merchant_name: typeof qris.merchant_name === 'string' && qris.merchant_name.trim() ? qris.merchant_name.trim() : null,
        },
        TRANSFER: {
          enabled: transfer.enabled,
          accounts: accounts.map((acc) => {
            const a = acc as Record<string, string>;
            return {
              bank_name: a.bank_name.trim(),
              account_number: a.account_number.trim(),
              account_holder: a.account_holder.trim(),
            };
          }),
        },
        LAINNYA: { enabled: (methods.LAINNYA as { enabled: boolean }).enabled },
      },
    },
  };
}

export type LoyaltyThresholdsFieldErrors = Partial<
  Record<'loyalty_silver_min' | 'loyalty_gold_min', string>
>;

const MAX_LOYALTY_THRESHOLD = 1_000_000_000;

export function validateLoyaltyThresholdsPayload(payload: {
  loyalty_silver_min: unknown;
  loyalty_gold_min: unknown;
}): {
  valid: boolean;
  sanitized?: { loyalty_silver_min: number; loyalty_gold_min: number };
  fieldErrors: LoyaltyThresholdsFieldErrors;
  errorMessage?: string;
} {
  const fieldErrors: LoyaltyThresholdsFieldErrors = {};
  const silver = Number(payload.loyalty_silver_min);
  const gold = Number(payload.loyalty_gold_min);

  if (!Number.isInteger(silver) || silver <= 0 || silver > MAX_LOYALTY_THRESHOLD) {
    fieldErrors.loyalty_silver_min = `Batas Silver harus bilangan bulat antara 1 hingga ${MAX_LOYALTY_THRESHOLD.toLocaleString('id-ID')}.`;
  }
  if (!Number.isInteger(gold) || gold <= 0 || gold > MAX_LOYALTY_THRESHOLD) {
    fieldErrors.loyalty_gold_min = `Batas Gold harus bilangan bulat antara 1 hingga ${MAX_LOYALTY_THRESHOLD.toLocaleString('id-ID')}.`;
  }
  if (!fieldErrors.loyalty_silver_min && !fieldErrors.loyalty_gold_min && gold <= silver) {
    fieldErrors.loyalty_gold_min = 'Batas Gold harus lebih besar dari batas Silver.';
  }

  const hasErrors = Object.keys(fieldErrors).length > 0;
  return {
    valid: !hasErrors,
    sanitized: hasErrors ? undefined : { loyalty_silver_min: silver, loyalty_gold_min: gold },
    fieldErrors,
    errorMessage: hasErrors ? 'Periksa kembali batas tier loyalitas yang ditandai.' : undefined,
  };
}
