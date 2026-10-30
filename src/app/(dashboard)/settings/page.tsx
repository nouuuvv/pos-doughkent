import * as React from 'react';
import { SectionHeading } from '@/components/ui/section-heading';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';

export const metadata = {
  title: 'Pengaturan | Puri Donuts Operasional',
  description: 'Konfigurasi profil toko, informasi kasir, dan pengaturan operasional.',
};

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <SectionHeading
        title="Pengaturan Sistem"
        description="Kelola informasi profil toko Puri Donuts, akun kasir, dan preferensi operasional."
        action={
          <Button variant="primary" icon="check_circle">
            Simpan Perubahan
          </Button>
        }
      />
      <EmptyState
        icon="settings"
        title="Pengaturan &amp; Konfigurasi Toko"
        description="Pengaturan profil usaha, nomor hotline WhatsApp, printer kasir termal, dan format struk dapat disesuaikan pada modul pengaturan."
      />
    </div>
  );
}
