'use client';

import * as React from 'react';
import { useSaveMorph } from './use-morph-status';
import { useState } from 'react';
import { Save } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ImageUpload, deleteStorageObjectByUrl } from '@/components/ui/image-upload';
import { IMAGE_UPLOAD_PRESETS } from '@/lib/utils/image-upload';
import { Badge } from '@/components/ui/badge';
import { updateBusinessProfileAction } from '@/app/actions/settings';
import type { BusinessProfileFieldErrors } from '@/lib/services/settings-validator';
import type { StoreSettings, UpdateBusinessProfilePayload } from '@/types/settings';

interface BusinessProfileSectionProps {
  initialSettings: StoreSettings | null;
  initialError?: string | null;
  canEdit: boolean;
  userRoleLabel: string;
}

interface FormState {
  store_name: string;
  tagline: string;
  logo_url: string;
  address: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
}

function toFormState(settings: StoreSettings): FormState {
  return {
    store_name: settings.store_name ?? '',
    tagline: settings.tagline ?? '',
    logo_url: settings.logo_url ?? '',
    address: settings.address ?? '',
    phone: settings.phone ?? '',
    whatsapp: settings.whatsapp ?? '',
    email: settings.email ?? '',
    website: settings.website ?? '',
  };
}

function renderDisplayValue(value: string | null | undefined, emptyText = 'Belum dikonfigurasi') {
  if (!value || value.trim().length === 0) {
    return <span className="text-ink-muted/60 italic">{emptyText}</span>;
  }
  return <span className="text-ink font-medium break-words">{value}</span>;
}

export function BusinessProfileSection({
  initialSettings,
  initialError,
  canEdit,
  userRoleLabel,
}: BusinessProfileSectionProps) {
  const [settings, setSettings] = useState<StoreSettings | null>(initialSettings);
  const [isEditing, setIsEditing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const saveMorph = useSaveMorph(isSubmitting);
  const [form, setForm] = useState<FormState>(() =>
    initialSettings
      ? toFormState(initialSettings)
      : {
          store_name: '',
          tagline: '',
          logo_url: '',
          address: '',
          phone: '',
          whatsapp: '',
          email: '',
          website: '',
        }
  );
  const [fieldErrors, setFieldErrors] = useState<BusinessProfileFieldErrors>({});
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(initialError ? { type: 'error', message: initialError } : null);

  const handleFieldChange = (field: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleStartEdit = () => {
    if (!canEdit || !settings) return;
    setForm(toFormState(settings));
    setFieldErrors({});
    setFeedback(null);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    if (settings) {
      setForm(toFormState(settings));
    }
    setFieldErrors({});
    setFeedback(null);
    setIsEditing(false);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canEdit || isSubmitting) return;

    setIsSubmitting(true);
    setFeedback(null);
    setFieldErrors({});

    const payload: UpdateBusinessProfilePayload = {
      store_name: form.store_name,
      tagline: form.tagline || null,
      logo_url: form.logo_url || null,
      address: form.address || null,
      phone: form.phone || null,
      whatsapp: form.whatsapp || null,
      email: form.email || null,
      website: form.website || null,
    };

    const previousLogoUrl = settings?.logo_url ?? null;
    try {
      const result = await updateBusinessProfileAction(payload);
      if (!result.success || !result.data) {
        setFieldErrors(result.fieldErrors ?? {});
        setFeedback({
          type: 'error',
          message: result.error || 'Gagal menyimpan perubahan profil bisnis.',
        });
        return;
      }
      if (previousLogoUrl && previousLogoUrl !== payload.logo_url) {
        void deleteStorageObjectByUrl(previousLogoUrl, IMAGE_UPLOAD_PRESETS.logo.bucket);
      }

      setSettings(result.data);
      setForm(toFormState(result.data));
      setIsEditing(false);
      setFeedback({
        type: 'success',
        message: 'Profil bisnis berhasil diperbarui.',
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'Terjadi gangguan jaringan saat menyimpan profil bisnis.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!settings) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col items-center justify-center text-center py-8 space-y-2">
            
            <p className="text-sm font-medium text-ink">
              Data profil bisnis tidak dapat dimuat
            </p>
            <p className="text-xs text-ink-muted max-w-md">
              {feedback?.message || 'Silakan muat ulang halaman atau hubungi administrator.'}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <CardTitle>Profil Bisnis</CardTitle>
            <Badge>
              {canEdit ? userRoleLabel : `${userRoleLabel} • Hanya Lihat`}
            </Badge>
          </div>
          <p className="text-xs text-ink-muted">
            Informasi identitas usaha yang ditampilkan pada portal operasional dan struk kasir.
          </p>
        </div>

        {canEdit && !isEditing && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            
            onClick={handleStartEdit}
          >
            Edit Profil
          </Button>
        )}
      </CardHeader>

      <CardContent className="p-4 md:p-6 space-y-5">
        {feedback && (
          <div
            role="status"
            className={`rounded-lg border px-4 py-3 text-sm flex items-start gap-2.5 ${
              feedback.type === 'success'
                ? 'bg-subtle border-line text-ink'
                : 'bg-danger-soft/40 border-error/30 text-on-error-container'
            }`}
          >
            
            <span>{feedback.message}</span>
          </div>
        )}

        {isEditing ? (
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="store_name"
                  className="block text-xs font-medium text-ink-muted"
                >
                  Nama Toko <span className="text-danger">*</span>
                </label>
                <Input
                  id="store_name"
                  name="store_name"
                  value={form.store_name}
                  onChange={(e) => handleFieldChange('store_name', e.target.value)}
                  placeholder="Contoh: Puri Donuts"
                  error={fieldErrors.store_name}
                  disabled={isSubmitting}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="tagline"
                  className="block text-xs font-medium text-ink-muted"
                >
                  Tagline
                </label>
                <Input
                  id="tagline"
                  name="tagline"
                  value={form.tagline}
                  onChange={(e) => handleFieldChange('tagline', e.target.value)}
                  placeholder="Contoh: Artisanal Handcrafted Bakery"
                  error={fieldErrors.tagline}
                  disabled={isSubmitting}
                />
              </div>

              <div className="md:col-span-2">
                <ImageUpload
                  value={form.logo_url || null}
                  onChange={(url) => handleFieldChange('logo_url', url ?? '')}
                  bucket={IMAGE_UPLOAD_PRESETS.logo.bucket}
                  pathPrefix={IMAGE_UPLOAD_PRESETS.logo.pathPrefix}
                  maxSidePx={IMAGE_UPLOAD_PRESETS.logo.maxSidePx}
                  quality={IMAGE_UPLOAD_PRESETS.logo.quality}
                  shape="square"
                  label="Logo Toko"
                  disabled={!canEdit || isSubmitting}
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <label
                  htmlFor="address"
                  className="block text-xs font-medium text-ink-muted"
                >
                  Alamat Lengkap
                </label>
                <textarea
                  id="address"
                  name="address"
                  rows={3}
                  value={form.address}
                  onChange={(e) => handleFieldChange('address', e.target.value)}
                  placeholder="Masukkan alamat lengkap toko"
                  disabled={isSubmitting}
                  className={`w-full px-3.5 py-2 bg-surface border ${
                    fieldErrors.address ? 'border-error ring-1 ring-error' : 'border-line'
                  } rounded-lg text-sm text-ink placeholder:text-ink-faint focus:border-accent focus:ring-1 focus:ring-primary outline-none transition-all `}
                />
                {fieldErrors.address && (
                  <p className="mt-1 text-xs text-danger font-medium">{fieldErrors.address}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="phone"
                  className="block text-xs font-medium text-ink-muted"
                >
                  Nomor Telepon
                </label>
                <Input
                  id="phone"
                  name="phone"
                  value={form.phone}
                  onChange={(e) => handleFieldChange('phone', e.target.value)}
                  placeholder="Contoh: 021-5551234"
                  error={fieldErrors.phone}
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="whatsapp"
                  className="block text-xs font-medium text-ink-muted"
                >
                  WhatsApp / Hotline
                </label>
                <Input
                  id="whatsapp"
                  name="whatsapp"
                  value={form.whatsapp}
                  onChange={(e) => handleFieldChange('whatsapp', e.target.value)}
                  placeholder="Contoh: 0812-3456-7890"
                  error={fieldErrors.whatsapp}
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="email"
                  className="block text-xs font-medium text-ink-muted"
                >
                  Email Bisnis
                </label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={(e) => handleFieldChange('email', e.target.value)}
                  placeholder="Contoh: kontak@puridonuts.id"
                  error={fieldErrors.email}
                  disabled={isSubmitting}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="website"
                  className="block text-xs font-medium text-ink-muted"
                >
                  Website
                </label>
                <Input
                  id="website"
                  name="website"
                  type="url"
                  value={form.website}
                  onChange={(e) => handleFieldChange('website', e.target.value)}
                  placeholder="https://puridonuts.id"
                  error={fieldErrors.website}
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-line/30">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleCancelEdit}
                disabled={isSubmitting}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                icon={<Save className="size-4" />}
                isLoading={isSubmitting}
                disabled={isSubmitting}
                className="min-w-[148px]"
              >
                {saveMorph === 'loading'
                  ? 'Menyimpan...'
                  : saveMorph === 'success'
                    ? 'Tersimpan'
                    : saveMorph === 'error'
                      ? 'Gagal Menyimpan'
                      : 'Simpan Perubahan'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-4 pb-4 border-b border-line/30">
              <div className="h-14 w-14 rounded-lg border border-line bg-subtle flex items-center justify-center overflow-hidden shrink-0">
                {settings.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={settings.logo_url}
                    alt={`Logo ${settings.store_name}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-sm font-semibold text-ink-muted">
                    {settings.store_name.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-ink truncate">
                  {settings.store_name}
                </h3>
                <p className="text-xs text-ink-muted truncate">
                  {settings.tagline || 'Tagline belum dikonfigurasi'}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 text-sm">
              <div className="md:col-span-2 space-y-1">
                <dt className="text-xs font-medium text-ink-muted">Alamat Lengkap</dt>
                <dd>{renderDisplayValue(settings.address)}</dd>
              </div>

              <div className="space-y-1">
                <dt className="text-xs font-medium text-ink-muted">Nomor Telepon</dt>
                <dd>{renderDisplayValue(settings.phone)}</dd>
              </div>

              <div className="space-y-1">
                <dt className="text-xs font-medium text-ink-muted">WhatsApp / Hotline</dt>
                <dd>{renderDisplayValue(settings.whatsapp)}</dd>
              </div>

              <div className="space-y-1">
                <dt className="text-xs font-medium text-ink-muted">Email Bisnis</dt>
                <dd>{renderDisplayValue(settings.email)}</dd>
              </div>

              <div className="space-y-1">
                <dt className="text-xs font-medium text-ink-muted">Website</dt>
                <dd>{renderDisplayValue(settings.website)}</dd>
              </div>
            </dl>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
