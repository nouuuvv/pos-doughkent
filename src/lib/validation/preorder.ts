import { z } from 'zod';

export const GOOGLE_MAPS_URL_REGEX =
  /^https:\/\/(www\.)?(google\.com\/maps|maps\.google\.com|maps\.app\.goo\.gl|goo\.gl\/maps)/i;

export const preorderConfigSchema = z.object({
  default_delivery_fee: z.number().min(0, 'Ongkos kirim minimal Rp 0.'),
  daily_capacity: z.number().int().min(0, 'Kapasitas harian minimal 0.'),
  min_lead_hours: z.number().int().min(0, 'Jeda minimal 0 jam.'),
});

export const createPreorderSchema = z
  .object({
    customer_id: z.string().uuid('Pilih pelanggan terlebih dahulu.'),
    handover_type: z.enum(['ANTAR', 'AMBIL']),
    scheduled_at: z
      .string()
      .min(1, 'Jadwal wajib diisi.')
      .refine((v) => {
        const ts = new Date(v).getTime();
        return !Number.isNaN(ts) && ts > Date.now() - 60_000;
      }, 'Jadwal tidak boleh di masa lalu.'),
    delivery_address: z.string().trim().max(300, 'Alamat maksimal 300 karakter.').optional().default(''),
    delivery_map_url: z
      .string()
      .trim()
      .optional()
      .default('')
      .refine(
        (v) => !v || GOOGLE_MAPS_URL_REGEX.test(v),
        'Tautan peta harus berupa link Google Maps (https://maps.google.com/... atau https://maps.app.goo.gl/...).'
      ),
    delivery_note: z.string().trim().max(200, 'Catatan antar maksimal 200 karakter.').optional().default(''),
    delivery_fee: z.number().min(0, 'Ongkos kirim minimal Rp 0.').default(0),
  })
  .superRefine((val, ctx) => {
    if (val.handover_type === 'ANTAR' && val.delivery_address.trim().length < 8) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['delivery_address'],
        message: 'Alamat pengantaran minimal 8 karakter.',
      });
    }
  });
