'use client';

import * as React from 'react';
import { Customer, LoyaltyTier } from '@/types';
import { createCustomer, updateCustomer } from '@/lib/services/customers-service';

interface AddCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddCustomer?: (customer: Customer) => void;
  onSuccess?: (customer: Customer, mode: 'create' | 'edit') => void;
  initialCustomer?: Customer | null;
}

export function AddCustomerModal({
  isOpen,
  onClose,
  onAddCustomer,
  onSuccess,
  initialCustomer,
}: AddCustomerModalProps) {
  const isEdit = Boolean(initialCustomer);

  const [name, setName] = React.useState('');
  const [phoneWhatsApp, setPhoneWhatsApp] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [errors, setErrors] = React.useState<{ name?: string; phoneWhatsApp?: string }>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (initialCustomer) {
      setName(initialCustomer.name);
      setPhoneWhatsApp(initialCustomer.phoneWhatsApp === '-' ? '' : initialCustomer.phoneWhatsApp);
      setEmail(initialCustomer.email === '-' ? '' : initialCustomer.email);
      setAddress('');
      setNotes('');
    } else {
      setName('');
      setPhoneWhatsApp('');
      setEmail('');
      setAddress('');
      setNotes('');
    }
    setErrors({});
    setSubmitError(null);
  }, [initialCustomer, isOpen]);

  const handleClose = () => {
    setErrors({});
    setSubmitError(null);
    onClose();
  };

  // Handle ESC key
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const newErrors: { name?: string; phoneWhatsApp?: string } = {};

    if (!name.trim()) {
      newErrors.name = 'Nama pelanggan wajib diisi';
    }

    if (!phoneWhatsApp.trim()) {
      newErrors.phoneWhatsApp = 'Nomor WhatsApp / telepon wajib diisi';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      let savedCustomer: Customer;

      if (isEdit && initialCustomer) {
        savedCustomer = await updateCustomer(initialCustomer.id, {
          name: name.trim(),
          phone: phoneWhatsApp.trim() || null,
          email: email.trim() || null,
        });
        onSuccess?.(savedCustomer, 'edit');
      } else {
        const randomCode = `CUS-${Math.floor(1000 + Math.random() * 9000)}`;
        savedCustomer = await createCustomer({
          name: name.trim(),
          phone: phoneWhatsApp.trim() || null,
          email: email.trim() || null,
          customer_code: randomCode,
        });
        onAddCustomer?.(savedCustomer);
        onSuccess?.(savedCustomer, 'create');
      }

      handleClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan data pelanggan ke database';
      setSubmitError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
        onClick={handleClose}
      />

      {/* Modal Container */}
      <div className="relative w-full max-w-lg bg-surface rounded-2xl border border-outline-variant shadow-xl overflow-hidden z-10 flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-primary-container/10 flex items-center justify-center text-primary-container">
              <span className="material-symbols-outlined text-[20px]">
                {isEdit ? 'manage_accounts' : 'person_add'}
              </span>
            </div>
            <div>
              <h2 className="text-lg font-bold text-on-surface">
                {isEdit ? 'Ubah Data Pelanggan' : 'Tambah Pelanggan Baru'}
              </h2>
              <p className="text-xs text-on-surface-variant">
                {isEdit
                  ? 'Perbarui profil dan kontak WhatsApp pelanggan setia'
                  : 'Daftarkan pelanggan baru ke database Supabase'}
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="text-on-surface-variant hover:text-on-surface p-1.5 rounded-lg hover:bg-surface-container-high transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Modal Body / Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {submitError && (
            <div className="p-3 rounded-xl bg-error-container/40 border border-error/30 text-on-error-container text-xs flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] text-error shrink-0">error</span>
              <div>
                <p className="font-semibold">Gagal Menyimpan</p>
                <p className="text-[11px] mt-0.5">{submitError}</p>
              </div>
            </div>
          )}

          {/* Name Field */}
          <div>
            <label className="block text-xs font-semibold text-on-surface uppercase tracking-wider mb-1.5">
              Nama Pelanggan <span className="text-error">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="Contoh: Sarah Wijaya"
              className={`w-full px-3.5 py-2 text-sm bg-surface-container-lowest border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary ${
                errors.name
                  ? 'border-error text-error focus:border-error'
                  : 'border-outline-variant text-on-surface focus:border-primary'
              }`}
            />
            {errors.name && (
              <p className="text-xs text-error mt-1 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">error</span>
                {errors.name}
              </p>
            )}
          </div>

          {/* WhatsApp / Phone */}
          <div>
            <label className="block text-xs font-semibold text-on-surface uppercase tracking-wider mb-1.5">
              No. WhatsApp / Telepon <span className="text-error">*</span>
            </label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[18px]">
                call
              </span>
              <input
                type="text"
                value={phoneWhatsApp}
                onChange={(e) => {
                  setPhoneWhatsApp(e.target.value);
                  if (errors.phoneWhatsApp) setErrors((prev) => ({ ...prev, phoneWhatsApp: undefined }));
                }}
                placeholder="0812-3456-7890"
                className={`w-full pl-9 pr-3.5 py-2 text-sm bg-surface-container-lowest border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary ${
                  errors.phoneWhatsApp
                    ? 'border-error text-error focus:border-error'
                    : 'border-outline-variant text-on-surface focus:border-primary'
                }`}
              />
            </div>
            {errors.phoneWhatsApp && (
              <p className="text-xs text-error mt-1 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">error</span>
                {errors.phoneWhatsApp}
              </p>
            )}
          </div>

          {/* Email */}
          <div>
            <label className="block text-xs font-semibold text-on-surface uppercase tracking-wider mb-1.5">
              Alamat Email (Opsional)
            </label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[18px]">
                mail
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="sarah.w@email.com"
                className="w-full pl-9 pr-3.5 py-2 text-sm bg-surface-container-lowest border border-outline-variant rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>

          {/* Loyalty Tier Display (Read-Only & Database Automated) */}
          <div>
            <label className="block text-xs font-semibold text-on-surface uppercase tracking-wider mb-1.5">
              Tingkat Loyalitas
            </label>
            <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant/60 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-surface-container-highest flex items-center justify-center text-primary shrink-0">
                  <span className="material-symbols-outlined text-[20px]">workspace_premium</span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-on-surface">
                      {initialCustomer ? initialCustomer.loyaltyTier : 'BRONZE'}
                    </span>
                    <span className="text-[10px] text-primary bg-primary/10 px-2 py-0.5 rounded-full font-semibold">
                      Otomatis
                    </span>
                  </div>
                  <p className="text-[11px] text-on-surface-variant truncate">
                    {initialCustomer
                      ? 'Dihitung otomatis oleh sistem berdasarkan total belanja lunas.'
                      : 'Tier awal otomatis BRONZE (< Rp 500rb). Naik otomatis saat belanja bertambah.'}
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${
                  (initialCustomer?.loyaltyTier || 'BRONZE') === 'GOLD'
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : (initialCustomer?.loyaltyTier || 'BRONZE') === 'SILVER'
                    ? 'bg-slate-100 text-slate-800 border-slate-300'
                    : 'bg-orange-100 text-orange-900 border-orange-300'
                }`}
              >
                {initialCustomer?.loyaltyTier || 'BRONZE'}
              </span>
            </div>
          </div>

          {/* Address */}
          <div>
            <label className="block text-xs font-semibold text-on-surface uppercase tracking-wider mb-1.5">
              Alamat Pengiriman (Opsional)
            </label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Contoh: Jl. Melawai No. 12, Kebayoran Baru, Jakarta Selatan"
              className="w-full px-3.5 py-2 text-sm bg-surface-container-lowest border border-outline-variant rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none"
            />
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-on-surface uppercase tracking-wider mb-1.5">
              Catatan Khusus (Opsional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Preferensi less sugar, langganan hampers kantor"
              className="w-full px-3.5 py-2 text-sm bg-surface-container-lowest border border-outline-variant rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>

          {/* Modal Actions */}
          <div className="pt-4 border-t border-outline-variant flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium text-on-surface-variant hover:text-on-surface bg-surface border border-outline-variant rounded-lg hover:bg-surface-container-low transition-colors disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium text-on-primary bg-primary-container hover:bg-primary-container/90 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm active:scale-[0.98] disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[18px]">
                    {isEdit ? 'save' : 'check'}
                  </span>
                  <span>{isEdit ? 'Simpan Perubahan' : 'Simpan Pelanggan'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
