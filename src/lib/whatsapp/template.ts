import { z } from 'zod';
import type { WhatsAppPreorderTemplates, WhatsAppTemplates } from '../../types/settings.ts';

export type TemplateKind = 'receipt_greeting' | 'greet' | 'preorder';

export const ALLOWED_VARS: Record<TemplateKind, readonly string[]> = {
  receipt_greeting: ['nama', 'toko'],
  greet: ['nama', 'nama_lengkap', 'toko', 'terakhir_beli', 'produk_favorit', 'level'],
  preorder: [
    'nama',
    'toko',
    'nomor',
    'tanggal',
    'jam',
    'ringkasan_item',
    'total',
    'alamat',
    'metode_serah',
  ],
};

export const DEFAULT_PREORDER_TEMPLATES: WhatsAppPreorderTemplates = {
  preorder_confirm:
    'Halo Kak {nama}, pesanan {nomor} di {toko} sudah kami catat.\nJadwal: {tanggal} pukul {jam} ({metode_serah})\nPesanan: {ringkasan_item}\nTotal: {total} (dibayar saat serah terima). Terima kasih!',
  preorder_delivering:
    'Halo Kak {nama}, pesanan {nomor} dari {toko} sedang dalam perjalanan ke {alamat}. Total {total}. Mohon ditunggu ya!',
  preorder_payment_reminder:
    'Halo Kak {nama}, sekadar mengingatkan pembayaran pesanan {nomor} di {toko} sebesar {total}. Terima kasih!',
  preorder_ready_pickup:
    'Halo Kak {nama}, pesanan {nomor} di {toko} sudah siap diambil! Total: {total}. Ditunggu ya Kak.',
};

export const DEFAULT_WHATSAPP_TEMPLATES: WhatsAppTemplates = {
  receipt_greeting: 'Terima kasih, Kak {nama}!',
  greet: [
    {
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Sapaan biasa',
      body: 'Halo Kak {nama}, ini {toko}. Sudah lama tidak mampir, ditunggu ya.',
    },
  ],
  preorder: DEFAULT_PREORDER_TEMPLATES,
};

export interface TemplateVars {
  nama?: string | null;
  nama_lengkap?: string | null;
  toko?: string | null;
  terakhir_beli?: string | null;
  produk_favorit?: string | null;
  level?: string | null;
  nomor?: string | null;
  tanggal?: string | null;
  jam?: string | null;
  ringkasan_item?: string | null;
  total?: string | null;
  alamat?: string | null;
  metode_serah?: string | null;
}

export function formatFirstName(raw: string | null | undefined): string {
  const clean = raw?.trim();
  if (!clean) return 'pelanggan';
  const first = clean.split(/\s+/)[0] || '';
  if (!first) return 'pelanggan';
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

export function validateTemplate(
  body: string,
  kind: TemplateKind
): { valid: boolean; error?: string } {
  const allowed = ALLOWED_VARS[kind];
  const allowedList = allowed.map((v) => `{${v}}`).join(', ');

  // Check balanced braces
  let depth = 0;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === '{') {
      depth += 1;
      if (depth > 1) {
        return {
          valid: false,
          error: `Tanda kurung kurawal tidak seimbang. Pilihan variabel: ${allowedList}`,
        };
      }
    } else if (ch === '}') {
      depth -= 1;
      if (depth < 0) {
        return {
          valid: false,
          error: `Tanda kurung kurawal tidak seimbang. Pilihan variabel: ${allowedList}`,
        };
      }
    }
  }
  if (depth !== 0) {
    return {
      valid: false,
      error: `Tanda kurung kurawal tidak seimbang. Pilihan variabel: ${allowedList}`,
    };
  }

  const matches = body.matchAll(/\{([^}]*)\}/g);
  for (const m of matches) {
    const key = m[1];
    if (!allowed.includes(key)) {
      return {
        valid: false,
        error: `Variabel {${key}} tidak dikenal. Pilihan: ${allowedList}`,
      };
    }
  }

  return { valid: true };
}

export function renderTemplate(
  body: string,
  vars: TemplateVars,
  kind: TemplateKind
): string {
  const allowed = ALLOWED_VARS[kind];
  const fullName = vars.nama_lengkap?.trim() || vars.nama?.trim() || 'pelanggan';
  const values = new Map<string, string>([
    ['nama', formatFirstName(vars.nama ?? vars.nama_lengkap)],
    ['nama_lengkap', fullName],
    ['toko', vars.toko?.trim() || 'Puri Donuts'],
    ['terakhir_beli', vars.terakhir_beli?.trim() || 'beberapa waktu lalu'],
    ['produk_favorit', vars.produk_favorit?.trim() || 'donat kami'],
    ['level', vars.level?.trim() || ''],
    ['nomor', vars.nomor?.trim() || ''],
    ['tanggal', vars.tanggal?.trim() || ''],
    ['jam', vars.jam?.trim() || ''],
    ['ringkasan_item', vars.ringkasan_item?.trim() || ''],
    ['total', vars.total?.trim() || ''],
    ['alamat', vars.alamat?.trim() || ''],
    ['metode_serah', vars.metode_serah?.trim() || ''],
  ]);

  const replaced = body.replace(/\{([a-z_]+)\}/g, (match, key: string) => {
    if (!allowed.includes(key)) return match;
    return values.get(key) ?? match;
  });

  // Strip ASCII control chars except newline (\n) and tab (\t), collapse double spaces per line
  return replaced
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .split(/\r?\n/)
    .map((line) => line.replace(/ {2,}/g, ' ').trimEnd())
    .join('\n')
    .trim();
}

export function buildWaLink(phone: string | null | undefined, text?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
      ? digits
      : digits.startsWith('8')
        ? `62${digits}`
        : digits;
  if (!text?.trim()) return `https://wa.me/${normalized}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export const whatsappGreetTemplateSchema = z.object({
  id: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(1, 'Nama template wajib diisi.')
    .max(30, 'Nama template maksimal 30 karakter.'),
  body: z
    .string()
    .trim()
    .min(1, 'Isi pesan wajib diisi.')
    .max(500, 'Isi pesan maksimal 500 karakter.')
    .superRefine((val, ctx) => {
      const check = validateTemplate(val, 'greet');
      if (!check.valid) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: check.error });
      }
    }),
});

const preorderBodySchema = z
  .string()
  .trim()
  .min(1, 'Isi pesan wajib diisi.')
  .max(600, 'Isi pesan maksimal 600 karakter.')
  .superRefine((val, ctx) => {
    const check = validateTemplate(val, 'preorder');
    if (!check.valid) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: check.error });
    }
  });

export const whatsappPreorderTemplatesSchema = z.object({
  preorder_confirm: preorderBodySchema,
  preorder_delivering: preorderBodySchema,
  preorder_payment_reminder: preorderBodySchema,
  preorder_ready_pickup: preorderBodySchema,
});

export const whatsappTemplatesSchema = z.object({
  receipt_greeting: z
    .string()
    .trim()
    .max(80, 'Sapaan struk maksimal 80 karakter.')
    .superRefine((val, ctx) => {
      if (!val) return;
      const check = validateTemplate(val, 'receipt_greeting');
      if (!check.valid) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: check.error });
      }
    }),
  greet: z
    .array(whatsappGreetTemplateSchema)
    .min(1, 'Minimal harus ada satu template sapaan.')
    .max(5, 'Maksimal 5 template sapaan.'),
  preorder: whatsappPreorderTemplatesSchema.optional(),
});
