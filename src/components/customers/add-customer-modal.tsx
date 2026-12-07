'use client';

import * as React from 'react';
import { Customer, LoyaltyTier } from '@/types';
import { createCustomer, updateCustomer } from '@/lib/services/customers-service';
import { notify } from '@/lib/notify';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

interface AddCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (customer: Customer, mode: 'create' | 'edit') => void;
  initialCustomer?: Customer | null;
}

export function AddCustomerModal({
  isOpen,
  onClose,
  onSuccess,
  initialCustomer,
}: AddCustomerModalProps) {
  const isEdit = Boolean(initialCustomer);
  const [name, setName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [loyaltyTier, setLoyaltyTier] = React.useState<LoyaltyTier>('BRONZE');
  const [notes, setNotes] = React.useState('');
  const [nameError, setNameError] = React.useState<string | undefined>();
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [syncKey, setSyncKey] = React.useState<{ isOpen: boolean; id: string | null }>({
    isOpen: false,
    id: null,
  });
  const currentId = initialCustomer?.id ?? null;
  if (syncKey.isOpen !== isOpen || syncKey.id !== currentId) {
    setSyncKey({ isOpen, id: currentId });
    if (isOpen) {
      setName(initialCustomer?.name ?? '');
      setPhone(
        initialCustomer?.phoneWhatsApp && initialCustomer.phoneWhatsApp !== '-'
          ? initialCustomer.phoneWhatsApp
          : ''
      );
      setEmail(initialCustomer?.email ?? '');
      setAddress('');
      setLoyaltyTier(initialCustomer?.loyaltyTier ?? 'BRONZE');
      setNotes('');
      setNameError(undefined);
      setSubmitError(null);
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!name.trim()) {
      setNameError('Nama pelanggan wajib diisi.');
      return;
    }
    setNameError(undefined);
    setIsSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
        address: address.trim() || null,
        loyalty_tier: loyaltyTier,
        notes: notes.trim() || null,
      };
      const saved =
        isEdit && initialCustomer
          ? await updateCustomer(initialCustomer.id, payload)
          : await createCustomer(payload);
      onSuccess?.(saved, isEdit ? 'edit' : 'create');
      notify.success(isEdit ? 'Pelanggan diperbarui.' : 'Pelanggan ditambahkan.');
      onClose();
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal menyimpan pelanggan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title={isEdit ? 'Edit Pelanggan' : 'Tambah Pelanggan'}
      footer={
        <>
          <Button variant="secondary" disabled={isSubmitting} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="customer-form" variant="primary" isLoading={isSubmitting}>
            {isEdit ? 'Simpan' : 'Tambah'}
          </Button>
        </>
      }
    >
      <form id="customer-form" onSubmit={handleSubmit} className="space-y-4">
        {submitError && (
          <p className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-xs font-medium text-danger">
            {submitError}
          </p>
        )}
        <Input
          label="Nama Pelanggan"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={nameError}
          required
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="No. WhatsApp / Telepon"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Select
            label="Tier"
            value={loyaltyTier}
            onChange={(e) => setLoyaltyTier(e.target.value as LoyaltyTier)}
          >
            <option value="BRONZE">Bronze</option>
            <option value="SILVER">Silver</option>
            <option value="GOLD">Gold</option>
          </Select>
        </div>
        <Input
          label="Email (Opsional)"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          label="Alamat (Opsional)"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
        <div className="space-y-1.5">
          <label htmlFor="customer-notes" className="block text-xs font-medium text-ink">
            Catatan (Opsional)
          </label>
          <textarea
            id="customer-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-lg border border-line bg-surface p-3 text-base text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 md:text-sm"
          />
        </div>
      </form>
    </Dialog>
  );
}
