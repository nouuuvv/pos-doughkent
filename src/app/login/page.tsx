import * as React from 'react';
import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth/login-form';

export const metadata: Metadata = {
  title: 'Masuk | Puri Donuts',
  description: 'Masuk ke Puri Donuts.',
};

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-bg p-4">
      <div className="w-full max-w-sm rounded-lg border border-line bg-surface p-6 space-y-6">
        <div className="space-y-1 text-center">
          <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-lg bg-accent text-sm font-semibold text-on-accent">
            PD
          </div>
          <h1 className="text-2xl font-semibold text-ink">Puri Donuts</h1>
        </div>

        <React.Suspense
          fallback={<p className="py-6 text-center text-sm text-ink-muted">Memuat...</p>}
        >
          <LoginForm />
        </React.Suspense>
      </div>
    </div>
  );
}
