'use client';

import * as React from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Star, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  ALLOWED_VARS,
  DEFAULT_PREORDER_TEMPLATES,
  DEFAULT_WHATSAPP_TEMPLATES,
  renderTemplate,
  validateTemplate,
} from '@/lib/whatsapp/template';
import { buildReceiptText } from '@/lib/receipt/receipt-text';
import { updateWhatsAppTemplatesAction } from '@/app/actions/whatsapp-templates';
import { notify } from '@/lib/notify';
import type { StoreSettings, WhatsAppGreetTemplate, WhatsAppTemplates } from '@/types/settings';
import { WhatsAppPreview } from './whatsapp-preview';
import { WhatsAppPreorderTemplatesGroup } from './whatsapp-preorder-templates';

interface WhatsAppTemplatesSectionProps {
  settings: StoreSettings;
  canEdit: boolean;
  onUpdated: (updated: StoreSettings) => void;
}

export function WhatsAppTemplatesSection({
  settings,
  canEdit,
  onUpdated,
}: WhatsAppTemplatesSectionProps) {
  const initialTemplates: WhatsAppTemplates =
    settings.whatsapp_templates?.greet?.length
      ? settings.whatsapp_templates
      : DEFAULT_WHATSAPP_TEMPLATES;
  const initialIncludeLink = settings.receipt_config?.whatsapp_include_link !== false;

  const [templates, setTemplates] = React.useState<WhatsAppTemplates>(initialTemplates);
  const [includeLink, setIncludeLink] = React.useState<boolean>(initialIncludeLink);
  const [saving, setSaving] = React.useState(false);
  const [deleteTargetId, setDeleteTargetId] = React.useState<string | null>(null);
  const textareaRefs = React.useRef<Record<string, HTMLTextAreaElement | null>>({});

  const isDirty =
    JSON.stringify(templates) !== JSON.stringify(initialTemplates) ||
    includeLink !== initialIncludeLink;

  const greetingValidation = templates.receipt_greeting.trim()
    ? validateTemplate(templates.receipt_greeting, 'receipt_greeting')
    : { valid: true };

  const insertVarAtCursor = (tplId: string, variable: string) => {
    const el = textareaRefs.current[tplId];
    const token = `{${variable}}`;
    setTemplates((prev) => ({
      ...prev,
      greet: prev.greet.map((g) => {
        if (g.id !== tplId) return g;
        if (!el) return { ...g, body: `${g.body}${token}` };
        const start = el.selectionStart ?? g.body.length;
        const end = el.selectionEnd ?? g.body.length;
        const nextBody = `${g.body.slice(0, start)}${token}${g.body.slice(end)}`;
        window.requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(start + token.length, start + token.length);
        });
        return { ...g, body: nextBody };
      }),
    }));
  };

  const handleSave = async () => {
    if (!canEdit || saving) return;
    setSaving(true);
    try {
      const res = await updateWhatsAppTemplatesAction({
        templates,
        whatsappIncludeLink: includeLink,
      });
      if (!res.success || !res.data) {
        notify.error(res.error || 'Gagal menyimpan template WhatsApp.');
        return;
      }
      onUpdated(res.data);
      notify.success('Template pesan WhatsApp disimpan.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = () => {
    setTemplates(DEFAULT_WHATSAPP_TEMPLATES);
    setIncludeLink(true);
  };

  const receiptPreviewText = buildReceiptText({
    order: {
      orderNumber: 'INV-2026-001',
      createdAt: '2026-12-05T04:33:00.000Z',
      items: [
        { name: 'Donat Cokelat', quantity: 2, unitPrice: 12000, subtotal: 24000 },
        { name: 'Kopi Susu', quantity: 1, unitPrice: 18000, subtotal: 18000 },
      ],
      subtotal: 42000,
      discountAmount: 0,
      taxAmount: 0,
      total: 42000,
      paymentMethodLabel: 'Tunai',
      isCash: true,
      cashReceived: 50000,
      changeAmount: 8000,
    },
    store: {
      storeName: settings.store_name,
      address: settings.address,
      phone: settings.phone,
      timezone: settings.timezone,
      footerMessage: settings.receipt_config?.footer_message,
      showAddress: settings.receipt_config?.show_address,
      showPhone: settings.receipt_config?.show_phone,
      showCustomerName: settings.receipt_config?.show_customer_name,
    },
    customerFirstName: 'Siti',
    greetingTemplate: templates.receipt_greeting,
    receiptUrl: includeLink ? 'https://pos.puridonuts.id/r/AbCdEfGhIjKlMnOpQrStUv' : null,
  });

  const moveTemplate = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= templates.greet.length) return;
    setTemplates((prev) => {
      const next = [...prev.greet];
      const [item] = next.splice(index, 1);
      next.splice(nextIdx, 0, item);
      return { ...prev, greet: next };
    });
  };

  const makePrimary = (index: number) => {
    if (index === 0) return;
    setTemplates((prev) => {
      const next = [...prev.greet];
      const [item] = next.splice(index, 1);
      next.unshift(item);
      return { ...prev, greet: next };
    });
  };

  const addTemplate = () => {
    if (templates.greet.length >= 5) return;
    const newItem: WhatsAppGreetTemplate = {
      id: crypto.randomUUID(),
      name: `Sapaan ${templates.greet.length + 1}`,
      body: 'Halo Kak {nama}, ada promo baru di {toko}!',
    };
    setTemplates((prev) => ({ ...prev, greet: [...prev.greet, newItem] }));
  };

  const confirmDelete = () => {
    if (!deleteTargetId || templates.greet.length <= 1) return;
    setTemplates((prev) => ({
      ...prev,
      greet: prev.greet.filter((g) => g.id !== deleteTargetId),
    }));
    setDeleteTargetId(null);
  };

  return (
    <div className="space-y-8 pb-20">
      {!canEdit && (
        <p className="text-xs text-ink-muted">Hanya owner yang dapat mengubah</p>
      )}

      {/* Struk section */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-ink">Struk</h2>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <Input
              label="Sapaan pembuka struk"
              maxLength={80}
              value={templates.receipt_greeting}
              disabled={!canEdit || saving}
              onChange={(e) =>
                setTemplates((prev) => ({ ...prev, receipt_greeting: e.target.value }))
              }
              error={greetingValidation.valid ? undefined : greetingValidation.error}
              helperText="Variabel: {nama}, {toko}"
            />

            <label className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-3.5 py-3 cursor-pointer">
              <span className="text-sm text-ink">Sertakan tautan struk digital</span>
              <input
                type="checkbox"
                checked={includeLink}
                disabled={!canEdit || saving}
                onChange={(e) => setIncludeLink(e.target.checked)}
                className="size-4 accent-accent"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-ink-muted">Pratinjau pesan struk</p>
            <WhatsAppPreview text={receiptPreviewText} />
          </div>
        </div>
      </section>

      {/* Sapa pelanggan section */}
      <section className="space-y-4 border-t border-line pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">Sapa pelanggan</h2>
          {canEdit && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={<RotateCcw className="size-3.5" />}
                onClick={handleResetDefault}
              >
                Kembalikan ke bawaan
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                icon={<Plus className="size-3.5" />}
                disabled={templates.greet.length >= 5}
                onClick={addTemplate}
              >
                Tambah template
              </Button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {templates.greet.map((tpl, index) => {
            const check = validateTemplate(tpl.body, 'greet');
            const rendered = renderTemplate(
              tpl.body,
              {
                nama: 'Siti Rahma',
                nama_lengkap: 'Siti Rahma',
                toko: settings.store_name,
                terakhir_beli: '2 minggu lalu',
                produk_favorit: 'Donat Cokelat',
                level: 'Silver',
              },
              'greet'
            );

            return (
              <div
                key={tpl.id}
                className="grid gap-4 rounded-lg border border-line bg-surface p-4 lg:grid-cols-2"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink-muted">
                      {index === 0 ? 'Utama' : `Template ${index + 1}`}
                    </span>
                    {canEdit && (
                      <div className="flex items-center gap-1">
                        {index > 0 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            icon={<Star className="size-3.5" />}
                            onClick={() => makePrimary(index)}
                          >
                            Jadikan utama
                          </Button>
                        )}
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => moveTemplate(index, -1)}
                          aria-label="Naikkan urutan"
                          className="flex size-8 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === templates.greet.length - 1}
                          onClick={() => moveTemplate(index, 1)}
                          aria-label="Turunkan urutan"
                          className="flex size-8 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={templates.greet.length <= 1}
                          onClick={() => setDeleteTargetId(tpl.id)}
                          aria-label="Hapus template"
                          className="flex size-8 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <Input
                    label="Nama template"
                    maxLength={30}
                    value={tpl.name}
                    disabled={!canEdit || saving}
                    onChange={(e) =>
                      setTemplates((prev) => ({
                        ...prev,
                        greet: prev.greet.map((g) =>
                          g.id === tpl.id ? { ...g, name: e.target.value } : g
                        ),
                      }))
                    }
                  />

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-ink-muted">Isi pesan</label>
                      <span className="text-[11px] text-ink-faint tabular-nums">
                        {tpl.body.length}/500
                      </span>
                    </div>
                    <textarea
                      ref={(el) => {
                        textareaRefs.current[tpl.id] = el;
                      }}
                      rows={3}
                      maxLength={500}
                      value={tpl.body}
                      disabled={!canEdit || saving}
                      aria-invalid={!check.valid}
                      onChange={(e) =>
                        setTemplates((prev) => ({
                          ...prev,
                          greet: prev.greet.map((g) =>
                            g.id === tpl.id ? { ...g, body: e.target.value } : g
                          ),
                        }))
                      }
                      className={`w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink focus:outline-none ${
                        check.valid ? 'border-line focus:border-accent' : 'border-danger'
                      }`}
                    />
                    {!check.valid && (
                      <p className="text-xs text-danger">{check.error}</p>
                    )}
                  </div>

                  {canEdit && (
                    <div className="flex flex-wrap gap-1.5">
                      {ALLOWED_VARS.greet.map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => insertVarAtCursor(tpl.id, v)}
                          className="rounded-full border border-line bg-subtle px-2.5 py-0.5 font-mono text-[11px] text-ink-muted hover:border-accent hover:text-ink cursor-pointer"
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

      <WhatsAppPreorderTemplatesGroup
        value={templates.preorder ?? DEFAULT_PREORDER_TEMPLATES}
        storeName={settings.store_name}
        canEdit={canEdit}
        onChange={(nextPreorder) =>
          setTemplates((prev) => ({ ...prev, preorder: nextPreorder }))
        }
      />

      {canEdit && isDirty && (
        <div className="sticky bottom-4 z-20 flex items-center justify-end gap-2 rounded-lg border border-line bg-surface px-4 py-3 shadow-md">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={saving}
            onClick={() => {
              setTemplates(initialTemplates);
              setIncludeLink(initialIncludeLink);
            }}
          >
            Batal
          </Button>
          <Button type="button" variant="primary" size="sm" isLoading={saving} onClick={() => void handleSave()}>
            Simpan
          </Button>
        </div>
      )}

      <Dialog
        open={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        title="Hapus template?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTargetId(null)}>
              Batal
            </Button>
            <Button variant="danger" onClick={confirmDelete}>
              Hapus
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">Template sapaan ini akan dihapus dari daftar.</p>
      </Dialog>
    </div>
  );
}
