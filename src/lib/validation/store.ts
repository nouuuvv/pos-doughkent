import { z } from 'zod';
import {
  ID_LANDLINE_OR_MOBILE_REGEX,
  ID_MOBILE_REGEX,
  normalizeMobileTo62,
  normalizeWebsiteUrl,
  stripPhoneSeparators,
} from './common.ts';

export const storeProfileSchema = z.object({
  store_name: z
    .string()
    .trim()
    .min(2, 'Nama toko minimal 2 karakter.')
    .max(50, 'Nama toko maksimal 50 karakter.'),
  tagline: z.string().trim().max(120, 'Tagline maksimal 120 karakter.').optional().nullable(),
  address: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || (v.length >= 5 && v.length <= 200), 'Alamat harus 5–200 karakter.'),
  phone: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? stripPhoneSeparators(v) : ''))
    .refine(
      (v) => v === '' || ID_LANDLINE_OR_MOBILE_REGEX.test(v),
      'Nomor telepon tidak valid (gunakan format 0333... atau 08...).'
    )
    .transform((v) => v || null),
  whatsapp: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? stripPhoneSeparators(v) : ''))
    .refine(
      (v) => v === '' || ID_MOBILE_REGEX.test(v),
      'Nomor WhatsApp harus nomor HP Indonesia yang valid.'
    )
    .transform((v) => (v ? normalizeMobileTo62(v) : null)),
  website: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? normalizeWebsiteUrl(v) : ''))
    .refine(
      (v) => v === '' || (v.includes('.') && /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(v)),
      'Alamat website tidak valid.'
    )
    .transform((v) => v || null),
  email: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Format email tidak valid.'),
  logo_url: z.string().trim().optional().nullable(),
});

export const operationalPreferencesSchema = z.object({
  default_tax_rate: z
    .number({ message: 'Tarif PPN harus berupa angka.' })
    .min(0, 'Tarif PPN minimal 0%.')
    .max(100, 'Tarif PPN maksimal 100%.')
    .refine((v) => Math.round(v * 100) === v * 100, 'Tarif PPN maksimal 2 angka di belakang koma.'),
  currency_symbol: z.string().trim().min(1, 'Simbol mata uang wajib diisi.').max(10),
  timezone: z.literal('Asia/Jakarta'),
  auto_lock_minutes: z.union([z.literal(0), z.literal(2), z.literal(5), z.literal(10), z.literal(15)]).default(10),
});

export function validateReceiptFooter(
  footer: string,
  paperSize: '58mm' | '80mm'
): { valid: boolean; error?: string } {
  if (!footer.trim()) return { valid: true };
  const lines = footer.split(/\r?\n/);
  if (lines.length > 2) {
    return { valid: false, error: 'Footer struk maksimal 2 baris.' };
  }
  const limit = paperSize === '58mm' ? 32 : 48;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].length > limit) {
      return {
        valid: false,
        error: `Baris ke-${i + 1} lebih dari ${limit} karakter dan akan terpotong di kertas ${paperSize}`,
      };
    }
  }
  return { valid: true };
}
