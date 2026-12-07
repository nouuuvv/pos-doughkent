import { z } from 'zod';

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Masukkan username atau email.'),
  password: z.string().min(1, 'Masukkan kata sandi.'),
});

export const usernameCheckSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Username minimal 3 karakter.')
  .max(20, 'Username maksimal 20 karakter.')
  .regex(
    /^[a-z0-9_](?:[a-z0-9._]*[a-z0-9_])?$/,
    'Username hanya boleh huruf kecil, angka, titik, atau garis bawah (tanpa titik di awal/akhir).'
  );

export type LoginFormValues = z.infer<typeof loginSchema>;

export function mapAuthError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('banned') || lower.includes('disabled')) {
    return 'Akun Anda dinonaktifkan. Hubungi pemilik toko.';
  }
  if (lower.includes('rate') || lower.includes('too many') || lower.includes('429')) {
    return 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.';
  }
  return 'Username/email atau kata sandi salah.';
}
