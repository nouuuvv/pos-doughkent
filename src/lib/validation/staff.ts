import { z } from 'zod';
import { ID_MOBILE_REGEX, normalizeMobileTo08, stripPhoneSeparators } from './common.ts';

const RESERVED_USERNAMES = new Set(['admin', 'owner', 'root', 'kasir', 'manager']);
const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password123',
  '11111111',
  '00000000',
  'qwerty123',
]);

export const staffUsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Username minimal 3 karakter.')
  .max(20, 'Username maksimal 20 karakter.')
  .regex(/^[a-z0-9._]+$/, 'Username hanya boleh huruf kecil, angka, titik, atau garis bawah.')
  .refine((v) => !v.startsWith('.') && !v.endsWith('.'), 'Username tidak boleh diawali atau diakhiri titik.')
  .refine((v) => !RESERVED_USERNAMES.has(v), 'Username ini tidak dapat digunakan.');

export const staffPhoneSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val ? stripPhoneSeparators(val) : ''))
  .refine(
    (val) => val === '' || ID_MOBILE_REGEX.test(val),
    'Nomor WhatsApp harus format HP Indonesia (contoh: 08123456789).'
  )
  .transform((val) => (val ? normalizeMobileTo08(val) : null));

export const createStaffSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Nama lengkap minimal 2 karakter.')
      .max(60, 'Nama lengkap maksimal 60 karakter.'),
    username: staffUsernameSchema,
    role: z.enum(['manager', 'cashier'], { message: 'Peran harus Manajer atau Kasir.' }),
    phone: staffPhoneSchema,
    password: z
      .string()
      .min(8, 'Kata sandi minimal 8 karakter.')
      .refine((v) => !COMMON_PASSWORDS.has(v.toLowerCase()), 'Kata sandi terlalu umum. Gunakan kombinasi lain.'),
  })
  .refine((d) => d.password.toLowerCase() !== d.username.toLowerCase(), {
    path: ['password'],
    message: 'Kata sandi tidak boleh sama dengan username.',
  });

export const updateStaffSchema = z.object({
  id: z.string().min(1, 'ID karyawan wajib ada.'),
  fullName: z
    .string()
    .trim()
    .min(2, 'Nama lengkap minimal 2 karakter.')
    .max(60, 'Nama lengkap maksimal 60 karakter.'),
  role: z.enum(['manager', 'cashier'], { message: 'Peran harus Manajer atau Kasir.' }),
  phone: staffPhoneSchema,
});

export function getPasswordStrength(pwd: string): 'lemah' | 'cukup' | 'kuat' {
  if (pwd.length < 8 || COMMON_PASSWORDS.has(pwd.toLowerCase())) return 'lemah';
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((r) => r.test(pwd)).length;
  return pwd.length >= 10 && classes >= 3 ? 'kuat' : 'cukup';
}
