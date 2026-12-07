import { z } from 'zod';
import { ID_MOBILE_REGEX, normalizeMobileTo08, stripPhoneSeparators } from './common.ts';

export const customerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama pelanggan minimal 2 karakter.')
    .max(60, 'Nama pelanggan maksimal 60 karakter.'),
  phone: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val ? stripPhoneSeparators(val) : ''))
    .refine(
      (val) => val === '' || ID_MOBILE_REGEX.test(val),
      'Nomor HP harus format Indonesia yang valid (contoh: 08123456789).'
    )
    .transform((val) => (val ? normalizeMobileTo08(val) : '')),
  email: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), 'Format email tidak valid.'),
  loyaltyTier: z.enum(['BRONZE', 'SILVER', 'GOLD']).default('BRONZE'),
  notes: z.string().trim().max(200, 'Catatan maksimal 200 karakter.').optional(),
});

export type CustomerFormValues = z.infer<typeof customerSchema>;
