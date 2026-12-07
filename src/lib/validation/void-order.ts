import { z } from 'zod';

export const VOID_REASONS = [
  'SALAH_INPUT',
  'PELANGGAN_BATAL',
  'SALAH_PEMBAYARAN',
  'UJI_COBA',
  'LAINNYA',
] as const;

export type VoidReason = (typeof VOID_REASONS)[number];

export const VOID_REASON_LABELS: Record<VoidReason, string> = {
  SALAH_INPUT: 'Salah input item atau jumlah',
  PELANGGAN_BATAL: 'Pelanggan membatalkan pesanan',
  SALAH_PEMBAYARAN: 'Salah metode atau nominal pembayaran',
  UJI_COBA: 'Transaksi uji coba',
  LAINNYA: 'Lainnya',
};

export const voidOrderSchema = z
  .object({
    reason: z.enum(VOID_REASONS, { message: 'Pilih alasan pembatalan.' }),
    note: z.string().trim().max(200, 'Catatan maksimal 200 karakter.').optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.reason === 'LAINNYA' && !val.note.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['note'],
        message: 'Catatan wajib diisi untuk alasan Lainnya.',
      });
    }
  });

export type VoidOrderFormValues = z.infer<typeof voidOrderSchema>;
