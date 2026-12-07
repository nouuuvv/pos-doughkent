'use client';

import * as React from 'react';
import { Copy, MessageCircle, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useStoreSettings } from '@/context/store-settings-context';
import { createReceiptShareAction } from '@/app/actions/receipt-share';
import {
  buildReceiptText,
  normalizeWaPhone,
  type ReceiptTextOrder,
} from '@/lib/receipt/receipt-text';
import { ID_MOBILE_REGEX, stripPhoneSeparators } from '@/lib/validation/common';
import { notify } from '@/lib/notify';

export interface ShareReceiptProps {
  orderId: string;
  order: ReceiptTextOrder;
  customerId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  onSaveCustomerPhone?: (phone: string) => Promise<void>;
}

export function ShareReceipt({
  orderId,
  order,
  customerId,
  customerName,
  customerPhone,
  onSaveCustomerPhone,
}: ShareReceiptProps) {
  const store = useStoreSettings();
  const [phoneInput, setPhoneInput] = React.useState('');
  const [phoneError, setPhoneError] = React.useState<string | null>(null);
  const [askPhone, setAskPhone] = React.useState(false);
  const [saveToCustomer, setSaveToCustomer] = React.useState(false);
  const [busy, setBusy] = React.useState<'wa' | 'copy' | 'img' | null>(null);

  const includeLink = store?.receipt_config?.whatsapp_include_link !== false;
  const firstName = customerName?.trim() ? customerName.trim().split(/\s+/)[0] : null;

  const canShareFiles = React.useMemo(() => {
    if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function') return false;
    try {
      const dummy = new File([''], 'struk.png', { type: 'image/png' });
      return navigator.canShare({ files: [dummy] });
    } catch {
      return false;
    }
  }, []);

  const buildTextWithLazyLink = async (): Promise<string> => {
    let receiptUrl: string | null = null;
    if (includeLink) {
      try {
        const res = await createReceiptShareAction(orderId);
        if (res.success) {
          receiptUrl = res.url;
        } else {
          notify.warning('Tautan struk tidak tersedia, struk dikirim sebagai teks.');
        }
      } catch {
        notify.warning('Tautan struk tidak tersedia, struk dikirim sebagai teks.');
      }
    }

    return buildReceiptText({
      order,
      store: {
        storeName: store?.store_name || 'Puri Donuts',
        address: store?.address,
        phone: store?.phone,
        timezone: store?.timezone || 'Asia/Jakarta',
        footerMessage: store?.receipt_config?.footer_message,
        showAddress: store?.receipt_config?.show_address,
        showPhone: store?.receipt_config?.show_phone,
        showCustomerName: store?.receipt_config?.show_customer_name,
      },
      receiptUrl,
      customerFirstName: firstName,
      greetingTemplate: store?.whatsapp_templates?.receipt_greeting,
    });
  };

  const openWhatsApp = async (targetPhone: string) => {
    setBusy('wa');
    try {
      const waPhone = normalizeWaPhone(targetPhone);
      if (!waPhone) {
        setPhoneError('Nomor WhatsApp tidak valid.');
        return;
      }
      if (saveToCustomer && customerId && onSaveCustomerPhone) {
        await onSaveCustomerPhone(waPhone);
      }
      const text = await buildTextWithLazyLink();
      window.open(`https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
      setAskPhone(false);
    } finally {
      setBusy(null);
    }
  };

  const handleWhatsAppClick = () => {
    if (customerPhone?.trim()) {
      void openWhatsApp(customerPhone);
    } else {
      setAskPhone(true);
    }
  };

  const handlePhoneSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = stripPhoneSeparators(phoneInput.trim());
    if (!ID_MOBILE_REGEX.test(cleaned)) {
      setPhoneError('Masukkan nomor HP Indonesia yang valid (08xx atau +628xx).');
      return;
    }
    setPhoneError(null);
    void openWhatsApp(cleaned);
  };

  const handleCopyText = async () => {
    setBusy('copy');
    try {
      const text = await buildTextWithLazyLink();
      await navigator.clipboard.writeText(text);
      notify.success('Teks struk disalin.');
    } catch {
      notify.error('Gagal menyalin teks struk.');
    } finally {
      setBusy(null);
    }
  };

  const handleShareImage = async () => {
    setBusy('img');
    try {
      const text = await buildTextWithLazyLink();
      const canvas = document.createElement('canvas');
      const lines = text.replace(/```/g, '').split('\n');
      const lineHeight = 22;
      canvas.width = 420;
      canvas.height = Math.max(240, lines.length * lineHeight + 48);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#111827';
      ctx.font = '14px monospace';
      lines.forEach((l, i) => ctx.fillText(l, 24, 32 + i * lineHeight));

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) return;
      const file = new File([blob], `struk-${order.orderNumber}.png`, { type: 'image/png' });

      if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Struk ${order.orderNumber}` });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `struk-${order.orderNumber}.png`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch {
      // User cancelled share sheet
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="primary"
          size="sm"
          icon={<MessageCircle className="size-4" />}
          isLoading={busy === 'wa'}
          disabled={busy !== null}
          onClick={handleWhatsAppClick}
        >
          Kirim WhatsApp
        </Button>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          icon={<Copy className="size-4" />}
          isLoading={busy === 'copy'}
          disabled={busy !== null}
          onClick={() => void handleCopyText()}
        >
          Salin teks struk
        </Button>

        {canShareFiles && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={<Share2 className="size-4" />}
            isLoading={busy === 'img'}
            disabled={busy !== null}
            onClick={() => void handleShareImage()}
          >
            Bagikan gambar struk
          </Button>
        )}
      </div>

      {askPhone && (
        <form onSubmit={handlePhoneSubmit} className="space-y-2 rounded-lg border border-line bg-subtle p-3">
          <Input
            label="No. WhatsApp pelanggan"
            type="tel"
            inputMode="tel"
            placeholder="081234567890"
            value={phoneInput}
            onChange={(e) => {
              setPhoneInput(e.target.value);
              setPhoneError(null);
            }}
            error={phoneError ?? undefined}
            autoFocus
          />
          {customerId && !customerPhone && onSaveCustomerPhone && (
            <label className="flex items-center gap-2 text-xs text-ink-muted cursor-pointer">
              <input
                type="checkbox"
                checked={saveToCustomer}
                onChange={(e) => setSaveToCustomer(e.target.checked)}
                className="size-4 rounded border-line accent-accent"
              />
              <span>Simpan ke pelanggan</span>
            </label>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setAskPhone(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={busy === 'wa'}>
              Kirim
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
