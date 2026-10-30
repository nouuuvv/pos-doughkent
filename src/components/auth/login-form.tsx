'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { loginAction, AuthActionResult } from '@/app/login/actions';

export function LoginForm() {
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get('next') || '/dashboard';

  const [state, formAction, isPending] = React.useActionState<AuthActionResult | null, FormData>(
    loginAction,
    null
  );

  const [showPassword, setShowPassword] = React.useState(false);

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="next" value={nextUrl} />

      {/* Error Alert Box */}
      {state?.error && (
        <div className="p-3.5 rounded-xl bg-error-container/20 border border-error/30 text-on-surface flex items-start gap-2.5 text-xs animate-in fade-in duration-150">
          <span className="material-symbols-outlined text-[18px] text-error shrink-0">
            error
          </span>
          <span className="font-medium text-error leading-relaxed">{state.error}</span>
        </div>
      )}

      {/* Email Input Field */}
      <div className="space-y-1.5">
        <label
          htmlFor="email"
          className="block text-xs font-bold text-on-surface tracking-wide uppercase"
        >
          Email Kasir / Staf
        </label>
        <div className="relative">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px] select-none pointer-events-none">
            mail
          </span>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="nama@puridonuts.id"
            className="w-full pl-10 pr-4 py-2.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-sm text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-shadow"
          />
        </div>
      </div>

      {/* Password Input Field */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="password"
            className="block text-xs font-bold text-on-surface tracking-wide uppercase"
          >
            Kata Sandi
          </label>
        </div>
        <div className="relative">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px] select-none pointer-events-none">
            lock
          </span>
          <input
            id="password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            placeholder="••••••••"
            className="w-full pl-10 pr-11 py-2.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-sm text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-shadow"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface p-1 rounded-md transition-colors cursor-pointer"
            aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
          >
            <span className="material-symbols-outlined text-[18px]">
              {showPassword ? 'visibility_off' : 'visibility'}
            </span>
          </button>
        </div>
      </div>

      {/* Submit Button */}
      <button
        type="submit"
        disabled={isPending}
        className="w-full py-3 px-4 bg-primary text-on-primary rounded-xl text-sm font-bold hover:bg-surface-tint active:scale-[0.99] transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {isPending ? (
          <>
            <span className="material-symbols-outlined text-[20px] animate-spin">refresh</span>
            <span>Memverifikasi Sesi...</span>
          </>
        ) : (
          <>
            <span className="material-symbols-outlined text-[20px]">login</span>
            <span>Masuk ke Sistem</span>
          </>
        )}
      </button>

      {/* Notice (No Public Registration) */}
      <div className="pt-2 text-center">
        <p className="text-[11px] text-on-surface-variant leading-relaxed">
          Puri Donuts Operations Portal adalah sistem internal toko.
          <br />
          Akun kasir dan manajer dikelola langsung oleh <strong>Owner Toko</strong>.
        </p>
      </div>
    </form>
  );
}
