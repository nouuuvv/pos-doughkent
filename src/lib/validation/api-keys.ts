import { z } from 'zod';
import { ALLOWED_API_KEY_SCOPES } from '../finance-integration/api-keys.ts';

const IP_REGEX =
  /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$|^[0-9a-fA-F:]{2,39}$/;

export function parseIpAllowlist(raw: string | null | undefined): string[] | null {
  if (!raw?.trim()) return null;
  const list = raw
    .split(/\r?\n|,/)
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length > 0 ? list : null;
}

export const createApiKeySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama kunci minimal 2 karakter.')
    .max(50, 'Nama kunci maksimal 50 karakter.'),
  scopes: z
    .array(z.string())
    .min(1, 'Minimal 1 izin (scope) wajib dipilih.')
    .refine(
      (arr) => arr.every((s) => ALLOWED_API_KEY_SCOPES.includes(s)),
      'Terdapat scope yang tidak valid.'
    ),
  expiryDays: z.union([z.literal(30), z.literal(90), z.literal(365), z.null()]),
  ipAllowlistRaw: z
    .string()
    .optional()
    .default('')
    .refine((val) => {
      const ips = parseIpAllowlist(val);
      if (!ips) return true;
      return ips.every((ip) => IP_REGEX.test(ip));
    }, 'Format IP tidak valid. Masukkan satu alamat IP per baris.'),
  rateLimitPerMin: z.coerce
    .number()
    .int()
    .min(10, 'Minimal 10 request/menit.')
    .max(600, 'Maksimal 600 request/menit.')
    .default(60),
});

export const updateApiKeySchema = createApiKeySchema.extend({
  id: z.string().uuid('ID kunci tidak valid.'),
});

export const rotateApiKeySchema = z.object({
  id: z.string().uuid('ID kunci tidak valid.'),
  graceHours: z.union([z.literal(1), z.literal(24), z.literal(168)]),
});
