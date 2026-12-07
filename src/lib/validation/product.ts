import { z } from 'zod';
import { hasLetterOrDigit } from './common.ts';

export const productSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama produk minimal 2 karakter.')
    .max(60, 'Nama produk maksimal 60 karakter.')
    .refine(hasLetterOrDigit, 'Nama produk tidak boleh hanya berisi simbol.'),
  category: z.string().trim().min(1, 'Kategori wajib dipilih.'),
  price: z
    .number({ message: 'Harga harus berupa angka.' })
    .int('Harga harus berupa angka bulat.')
    .min(500, 'Harga minimal Rp 500.')
    .max(10_000_000, 'Harga maksimal Rp 10.000.000.'),
  description: z.string().trim().max(300, 'Deskripsi maksimal 300 karakter.').optional().nullable(),
  imageUrl: z.string().trim().optional().nullable(),
  isAvailable: z.boolean().default(true),
});

export type ProductFormValues = z.infer<typeof productSchema>;
