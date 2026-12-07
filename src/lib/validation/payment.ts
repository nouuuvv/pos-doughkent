import { z } from 'zod';

export const bankAccountSchema = z.object({
  bank_name: z.string().trim().min(2, 'Nama bank minimal 2 karakter.').max(40),
  account_number: z
    .string()
    .trim()
    .regex(/^[0-9]+$/, 'Nomor rekening hanya boleh angka.')
    .min(5, 'Nomor rekening minimal 5 digit.')
    .max(20, 'Nomor rekening maksimal 20 digit.'),
  account_holder: z
    .string()
    .trim()
    .min(2, 'Nama pemilik rekening minimal 2 karakter.')
    .max(50, 'Nama pemilik rekening maksimal 50 karakter.'),
});

export const paymentConfigSchema = z
  .object({
    methods: z.object({
      TUNAI: z.object({ enabled: z.boolean() }),
      QRIS: z.object({
        enabled: z.boolean(),
        qris_image_url: z.string().nullable(),
        merchant_name: z.string().trim().max(60).nullable(),
      }),
      TRANSFER: z.object({
        enabled: z.boolean(),
        accounts: z
          .array(bankAccountSchema)
          .max(3, 'Maksimal 3 rekening transfer.')
          .refine((accounts) => {
            const keys = accounts.map(
              (a) => `${a.bank_name.toLowerCase()}::${a.account_number}`
            );
            return new Set(keys).size === keys.length;
          }, 'Rekening bank tidak boleh duplikat.'),
      }),
      LAINNYA: z.object({ enabled: z.boolean() }),
    }),
  })
  .refine(
    (data) => Object.values(data.methods).some((m) => m.enabled),
    { path: ['methods'], message: 'Minimal satu metode pembayaran harus aktif.' }
  );
