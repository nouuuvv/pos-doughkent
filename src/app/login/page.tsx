import * as React from 'react';
import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth/login-form';

export const metadata: Metadata = {
  title: 'Masuk | Puri Donuts Operations Portal',
  description: 'Portal autentikasi internal kasir dan manajemen Puri Donuts.',
};

export default function LoginPage() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-background select-none">
      {/* Background Decorative Gradient */}
      <div className="fixed inset-0 pointer-events-none opacity-40 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(111,78,55,0.15),rgba(255,255,255,0))]" />

      <div className="w-full max-w-md relative z-10">
        {/* Card Container */}
        <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl shadow-xl p-6 sm:p-8 space-y-6">
          {/* Brand Header */}
          <div className="text-center space-y-1.5">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary-container text-on-primary mb-2 shadow-xs">
              <span className="material-symbols-outlined text-[26px]">bakery_dining</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-primary tracking-tight">
              Puri Donuts
            </h1>
            <p className="text-xs text-on-surface-variant font-medium">
              Portal Operasional Toko &amp; Kasir POS
            </p>
          </div>

          {/* Form */}
          <React.Suspense
            fallback={
              <div className="p-8 text-center text-sm text-on-surface-variant flex items-center justify-center gap-2">
                <span className="material-symbols-outlined animate-spin text-lg">refresh</span>
                Memuat formulir...
              </div>
            }
          >
            <LoginForm />
          </React.Suspense>
        </div>

        {/* Footer info */}
        <p className="text-center text-[11px] text-on-surface-variant/80 mt-6 font-medium">
          &copy; {new Date().getFullYear()} Puri Donuts Handcrafted Bakery. Hak cipta dilindungi.
        </p>
      </div>
    </div>
  );
}
