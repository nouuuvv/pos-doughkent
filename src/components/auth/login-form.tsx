'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { resolveLoginEmail } from '@/lib/services/staff-validator';
import {
  loginSchema,
  mapAuthError,
  usernameCheckSchema,
  type LoginFormValues,
} from '@/lib/validation/auth';
import { checkUsername } from '@/app/login/actions';
import { loginWithPinAction } from '@/app/login/pin-actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PinKeypad } from './pin-keypad';
import { ForgotPinDialog } from './forgot-pin-dialog';

const LAST_USER_KEY = 'pos-last-username';

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function readLastUsername(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(LAST_USER_KEY) || '';
  } catch {
    return '';
  }
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = React.useState<'pin' | 'email'>('email');
  const [username, setUsername] = React.useState(readLastUsername);
  const [step, setStep] = React.useState<1 | 2>(1);
  const [checkingUsername, setCheckingUsername] = React.useState(false);
  const [usernameError, setUsernameError] = React.useState<string | null>(null);
  const [rateLimitUntil, setRateLimitUntil] = React.useState<number | null>(null);
  const usernameInputRef = React.useRef<HTMLInputElement>(null);
  const [pin, setPin] = React.useState('');
  const [pinSubmitting, setPinSubmitting] = React.useState(false);
  const [shakeKey, setShakeKey] = React.useState(0);
  const [lockedUntil, setLockedUntil] = React.useState<number | null>(null);
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  const [showPassword, setShowPassword] = React.useState(false);
  const [forgotOpen, setForgotOpen] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(() =>
    searchParams.get('reason') === 'nonaktif'
      ? 'Akun Anda dinonaktifkan. Hubungi pemilik toko.'
      : null
  );

  React.useEffect(() => {
    if (!lockedUntil && !rateLimitUntil) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (lockedUntil && t >= lockedUntil) setLockedUntil(null);
      if (rateLimitUntil && t >= rateLimitUntil) setRateLimitUntil(null);
    }, 500);
    return () => window.clearInterval(id);
  }, [lockedUntil, rateLimitUntil]);

  // Background re-verification of a remembered username when entering PIN mode
  React.useEffect(() => {
    if (mode !== 'pin' || step !== 1) return;
    const remembered = readLastUsername();
    if (!remembered) return;
    let active = true;
    void checkUsername(remembered).then((res) => {
      if (!active) return;
      if (res.status === 'ok') {
        setUsername(res.username);
        setUsernameError(null);
        setStep(2);
      } else if (res.status === 'not_found') {
        try {
          window.localStorage.removeItem(LAST_USER_KEY);
        } catch {
          // Ignore
        }
        setUsername('');
        setUsernameError('Akun tidak ditemukan, masukkan username lagi.');
      }
    });
    return () => {
      active = false;
    };
  }, [mode, step]);

  const remainingMs = lockedUntil ? Math.max(0, lockedUntil - nowMs) : 0;
  const isLocked = remainingMs > 0;
  const rateLimitSec = rateLimitUntil ? Math.max(0, Math.ceil((rateLimitUntil - nowMs) / 1000)) : 0;
  const isRateLimited = rateLimitSec > 0;

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: { identifier: '', password: '' },
  });

  const handleContinueUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkingUsername || isRateLimited) return;
    setUsernameError(null);
    setFormError(null);

    const raw = username.trim();
    if (raw.includes('@')) {
      setValue('identifier', raw);
      setMode('email');
      return;
    }

    const parsed = usernameCheckSchema.safeParse(raw);
    if (!parsed.success) {
      setUsernameError(parsed.error.issues[0]?.message || 'Format username tidak valid.');
      usernameInputRef.current?.focus();
      return;
    }

    setCheckingUsername(true);
    try {
      const res = await checkUsername(parsed.data);
      if (res.status === 'ok') {
        setUsername(res.username);
        setPin('');
        setStep(2);
        try {
          window.localStorage.setItem(LAST_USER_KEY, res.username);
        } catch {
          // Ignore
        }
        return;
      }
      if (res.status === 'email') {
        setValue('identifier', raw);
        setMode('email');
        return;
      }
      if (res.status === 'rate_limited') {
        setRateLimitUntil(Date.now() + res.retryAfterSeconds * 1000);
        setNowMs(Date.now());
        setUsernameError(`Terlalu banyak percobaan. Coba lagi dalam ${res.retryAfterSeconds} detik.`);
      } else if (res.status === 'not_found') {
        setUsernameError('Username tidak ditemukan. Periksa penulisan atau hubungi owner.');
      } else {
        setUsernameError(res.error);
      }
      usernameInputRef.current?.focus();
    } finally {
      setCheckingUsername(false);
    }
  };

  const handlePinComplete = async (enteredPin: string) => {
    if (pinSubmitting || isLocked) return;
    setPinSubmitting(true);
    setFormError(null);
    try {
      const res = await loginWithPinAction(username, enteredPin);
      if (res.status === 'ok') {
        router.push(res.redirectTo);
        router.refresh();
        return;
      }
      setPin('');
      setShakeKey((k) => k + 1);
      if (res.status === 'locked') {
        const until = new Date(res.lockedUntil).getTime();
        setLockedUntil(until);
        setNowMs(Date.now());
        setFormError('Terlalu banyak percobaan gagal.');
      } else if (res.status === 'invalid') {
        setFormError(`PIN salah. Sisa percobaan: ${res.attemptsLeft}`);
      } else {
        setFormError(res.error);
      }
    } finally {
      setPinSubmitting(false);
    }
  };

  const onEmailSubmit = async (values: LoginFormValues) => {
    setFormError(null);
    try {
      const supabase = createClient();
      const email = resolveLoginEmail(values.identifier);
      const { data: authData, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: values.password,
      });
      if (signInError) {
        setFormError(mapAuthError(signInError.message));
        return;
      }
      const nextParam = searchParams.get('next');
      let target = nextParam || '/dashboard';
      if (!nextParam && authData.user) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', authData.user.id)
          .maybeSingle();
        if (prof?.role === 'cashier') target = '/pos';
      }
      router.push(target);
      router.refresh();
    } catch {
      setFormError('Koneksi bermasalah. Coba lagi.');
    }
  };

  if (mode === 'email') {
    return (
      <div className="space-y-4">
        <form onSubmit={handleSubmit(onEmailSubmit)} className="space-y-4" noValidate>
          {formError && (
            <p
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-xs font-medium text-danger"
            >
              {formError}
            </p>
          )}
          <Input
            label="Email atau Username"
            type="text"
            autoComplete="username"
            placeholder="owner@puridonuts.id"
            error={errors.identifier?.message}
            {...register('identifier')}
          />
          <div className="relative">
            <Input
              label="Kata Sandi"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              error={errors.password?.message}
              className="pr-10"
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              className="absolute top-6 right-0 flex size-10 items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          <Button type="submit" variant="primary" size="md" isLoading={isSubmitting} className="w-full">
            Masuk
          </Button>
        </form>
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setMode('pin');
          }}
          className="w-full text-center text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
        >
          Masuk dengan PIN
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {formError && (
        <p
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-center text-xs font-medium text-danger"
        >
          {isLocked ? `Coba lagi dalam ${formatCountdown(remainingMs)}` : formError}
        </p>
      )}

      {step === 1 ? (
        <form onSubmit={(e) => void handleContinueUsername(e)} className="space-y-4" noValidate>
          <Input
            ref={usernameInputRef}
            label="Username"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value.toLowerCase());
              setUsernameError(null);
            }}
            onBlur={() => {
              const raw = username.trim();
              if (!raw || raw.includes('@')) return;
              const parsed = usernameCheckSchema.safeParse(raw);
              if (!parsed.success) {
                setUsernameError(parsed.error.issues[0]?.message || 'Format username tidak valid.');
              }
            }}
            error={
              isRateLimited
                ? `Terlalu banyak percobaan. Coba lagi dalam ${rateLimitSec} detik.`
                : usernameError ?? undefined
            }
            placeholder="rina.kasir"
            autoFocus
            required
          />
          <Button
            type="submit"
            variant="primary"
            size="md"
            isLoading={checkingUsername}
            disabled={checkingUsername || isRateLimited}
            className="w-full"
          >
            Lanjut
          </Button>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col items-center text-center">
            <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent">
              {username.slice(0, 2).toUpperCase()}
            </div>
            <p className="text-base font-semibold text-ink">@{username}</p>
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setPin('');
                setFormError(null);
                setLockedUntil(null);
                try {
                  window.localStorage.removeItem(LAST_USER_KEY);
                } catch {
                  // Ignore
                }
              }}
              className="mt-0.5 text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              Bukan @{username}?
            </button>
          </div>

          <PinKeypad
            value={pin}
            onChange={setPin}
            onComplete={handlePinComplete}
            disabled={pinSubmitting || isLocked}
            shakeKey={shakeKey}
          />

          <button
            type="button"
            onClick={() => setForgotOpen(true)}
            className="w-full text-center text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
          >
            Lupa PIN?
          </button>
        </div>
      )}

      <ForgotPinDialog
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        initialUsername={username}
        showUsernameInput={true}
      />

      <button
        type="button"
        onClick={() => {
          setFormError(null);
          setMode('email');
        }}
        className="w-full text-center text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
      >
        Masuk dengan email
      </button>
    </div>
  );
}
