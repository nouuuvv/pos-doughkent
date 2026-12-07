'use client';

import * as React from 'react';
import {
  ALLOWED_VARS,
  DEFAULT_PREORDER_TEMPLATES,
  renderTemplate,
  validateTemplate,
} from '@/lib/whatsapp/template';
import type { WhatsAppPreorderTemplates } from '@/types/settings';
import { WhatsAppPreview } from './whatsapp-preview';

export type PreorderTemplateKey = keyof WhatsAppPreorderTemplates;

const PREORDER_TEMPLATE_ITEMS: ReadonlyArray<{
  key: PreorderTemplateKey;
  title: string;
  description: string;
}> = [
  {
    key: 'preorder_confirm',
    title: 'Konfirmasi pesanan',
    description: 'Dikirim setelah pre-order dicatat di Kasir.',
  },
  {
    key: 'preorder_delivering',
    title: 'Sedang diantar',
    description: 'Dikirim saat pesanan mulai diantar ke alamat pelanggan.',
  },
  {
    key: 'preorder_ready_pickup',
    title: 'Siap diambil',
    description: 'Dikirim saat pesanan ambil sendiri sudah siap di toko.',
  },
  {
    key: 'preorder_payment_reminder',
    title: 'Pengingat pembayaran',
    description: 'Dikirim untuk mengingatkan pesanan yang belum dibayar.',
  },
];

interface WhatsAppPreorderTemplatesGroupProps {
  value: WhatsAppPreorderTemplates;
  storeName: string;
  canEdit: boolean;
  onChange: (next: WhatsAppPreorderTemplates) => void;
}

export function WhatsAppPreorderTemplatesGroup({
  value,
  storeName,
  canEdit,
  onChange,
}: WhatsAppPreorderTemplatesGroupProps) {
  const textareaRefs = React.useRef<Record<string, HTMLTextAreaElement | null>>({});

  const merged: WhatsAppPreorderTemplates = {
    ...DEFAULT_PREORDER_TEMPLATES,
    ...value,
  };

  const insertVar = (key: PreorderTemplateKey, variable: string) => {
    const el = textareaRefs.current[key];
    const token = `{${variable}}`;
    const body = merged[key];
    if (!el) {
      onChange({ ...merged, [key]: `${body}${token}` });
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const nextBody = `${body.slice(0, start)}${token}${body.slice(end)}`;
    onChange({ ...merged, [key]: nextBody });
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-ink">Pre-order</h2>
        <p className="text-xs text-ink-muted">
          4 template tetap untuk alur pre-order. Klik variabel untuk menyisipkan ke isi pesan.
        </p>
      </div>

      <div className="space-y-4">
        {PREORDER_TEMPLATE_ITEMS.map((item) => {
          const body = merged[item.key];
          const check = validateTemplate(body, 'preorder');
          const rendered = renderTemplate(
            body,
            {
              nama: 'Siti',
              toko: storeName,
              nomor: '#PO-20261206-1024',
              tanggal: '7 Des 2026',
              jam: '09:00',
              ringkasan_item: 'Donat Cokelat x6, Donat Keju x6',
              total: 'Rp 120.000',
              alamat: 'Jl. Melati No. 12, Jakarta',
              metode_serah: 'Diantar',
            },
            'preorder'
          );

          return (
            <div
              key={item.key}
              className="grid gap-6 rounded-xl border border-line bg-surface p-4 lg:grid-cols-2"
            >
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
                  <p className="text-xs text-ink-muted">{item.description}</p>
                </div>

                <div>
                  <textarea
                    ref={(el) => {
                      textareaRefs.current[item.key] = el;
                    }}
                    rows={4}
                    maxLength={600}
                    disabled={!canEdit}
                    value={body}
                    onChange={(e) => onChange({ ...merged, [item.key]: e.target.value })}
                    className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none disabled:bg-subtle disabled:text-ink-muted"
                  />
                  {!check.valid && (
                    <p className="mt-1 text-xs text-danger">{check.error}</p>
                  )}
                </div>

                {canEdit && (
                  <div className="flex flex-wrap gap-1.5">
                    {ALLOWED_VARS.preorder.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => insertVar(item.key, v)}
                        className="cursor-pointer rounded-full border border-line bg-subtle px-2.5 py-0.5 font-mono text-[11px] text-ink-muted hover:border-accent hover:text-ink"
                      >
                        {`{${v}}`}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-ink-muted">Pratinjau</p>
                <WhatsAppPreview text={rendered} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
