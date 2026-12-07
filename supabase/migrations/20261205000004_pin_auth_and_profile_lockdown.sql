-- ==============================================================================
-- Migration: 20261205000004_pin_auth_and_profile_lockdown.sql
-- Purpose  : 6-digit PIN credentials, attempt lockout ladder, verify_pin /
--            set_pin / unlock_pin / my_pin_status, and check_profile_update fix.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 1. PIN CREDENTIALS (service_role only)
CREATE TABLE IF NOT EXISTS public.pin_credentials (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  pin_hash TEXT NOT NULL,
  must_change BOOLEAN NOT NULL DEFAULT false,
  pin_changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.pin_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.pin_credentials FROM PUBLIC, anon, authenticated;

-- 2. PIN ATTEMPTS (service_role only)
CREATE TABLE IF NOT EXISTS public.pin_attempts (
  key TEXT PRIMARY KEY,
  failed INT NOT NULL DEFAULT 0,
  lock_count INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.pin_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.pin_attempts FROM PUBLIC, anon, authenticated;

-- 3. verify_pin(p_username, p_pin, p_ip) — service_role only
CREATE OR REPLACE FUNCTION public.verify_pin(
  p_username TEXT,
  p_pin TEXT,
  p_ip TEXT DEFAULT 'unknown'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_norm_user TEXT := lower(trim(COALESCE(p_username, '')));
  v_user_key TEXT := 'u:' || v_norm_user;
  v_ip_key TEXT := 'ip:' || COALESCE(NULLIF(trim(p_ip), ''), 'unknown');
  v_u_row public.pin_attempts%ROWTYPE;
  v_ip_row public.pin_attempts%ROWTYPE;
  v_user_id UUID;
  v_is_active BOOLEAN;
  v_pin_hash TEXT;
  v_must_change BOOLEAN := false;
  v_dummy_hash TEXT := '$2a$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234';
  v_matched BOOLEAN := false;
  v_new_failed INT;
  v_new_lock_count INT;
  v_lock_minutes INT;
  v_locked_until TIMESTAMPTZ;
BEGIN
  -- Serialize concurrent attempts by locking both rows in deterministic key order
  INSERT INTO public.pin_attempts (key) VALUES (v_user_key) ON CONFLICT (key) DO NOTHING;
  INSERT INTO public.pin_attempts (key) VALUES (v_ip_key) ON CONFLICT (key) DO NOTHING;

  SELECT * INTO v_ip_row FROM public.pin_attempts WHERE key = v_ip_key FOR UPDATE;
  SELECT * INTO v_u_row FROM public.pin_attempts WHERE key = v_user_key FOR UPDATE;

  -- Reset IP window after 15 minutes
  IF v_ip_row.updated_at < now() - INTERVAL '15 minutes' THEN
    v_ip_row.failed := 0;
    v_ip_row.locked_until := NULL;
  END IF;

  IF v_ip_row.locked_until IS NOT NULL AND v_ip_row.locked_until > now() THEN
    RETURN jsonb_build_object(
      'status', 'locked',
      'user_id', NULL,
      'must_change', false,
      'attempts_left', 0,
      'locked_until', v_ip_row.locked_until
    );
  END IF;

  IF v_u_row.locked_until IS NOT NULL AND v_u_row.locked_until > now() THEN
    RETURN jsonb_build_object(
      'status', 'locked',
      'user_id', NULL,
      'must_change', false,
      'attempts_left', 0,
      'locked_until', v_u_row.locked_until
    );
  END IF;

  SELECT p.id, p.is_active, pc.pin_hash, pc.must_change
  INTO v_user_id, v_is_active, v_pin_hash, v_must_change
  FROM public.profiles p
  LEFT JOIN public.pin_credentials pc ON pc.user_id = p.id
  WHERE p.username = v_norm_user;

  -- Constant-time-like crypt even when user/PIN does not exist or is inactive
  IF v_user_id IS NULL OR v_is_active IS NOT TRUE OR v_pin_hash IS NULL THEN
    PERFORM extensions.crypt(COALESCE(p_pin, ''), v_dummy_hash);
    v_matched := false;
  ELSE
    v_matched := (extensions.crypt(COALESCE(p_pin, ''), v_pin_hash) = v_pin_hash);
  END IF;

  IF v_matched THEN
    UPDATE public.pin_attempts
    SET failed = 0, lock_count = 0, locked_until = NULL, updated_at = now()
    WHERE key = v_user_key;

    RETURN jsonb_build_object(
      'status', 'ok',
      'user_id', v_user_id,
      'must_change', COALESCE(v_must_change, false),
      'attempts_left', 5,
      'locked_until', NULL
    );
  END IF;

  -- Increment IP counter (30 failures per 15 min)
  v_ip_row.failed := v_ip_row.failed + 1;
  IF v_ip_row.failed >= 30 THEN
    v_ip_row.locked_until := now() + INTERVAL '15 minutes';
  END IF;
  UPDATE public.pin_attempts
  SET failed = v_ip_row.failed, locked_until = v_ip_row.locked_until, updated_at = now()
  WHERE key = v_ip_key;

  -- Increment username counter & apply lock ladder (1m -> 5m -> 15m -> 30m max)
  v_new_failed := v_u_row.failed + 1;
  v_new_lock_count := v_u_row.lock_count;
  v_locked_until := NULL;

  IF v_new_failed >= 5 THEN
    v_new_lock_count := v_new_lock_count + 1;
    v_lock_minutes := CASE v_new_lock_count
      WHEN 1 THEN 1
      WHEN 2 THEN 5
      WHEN 3 THEN 15
      ELSE 30
    END;
    v_locked_until := now() + make_interval(mins => v_lock_minutes);
    v_new_failed := 0;
  END IF;

  UPDATE public.pin_attempts
  SET failed = v_new_failed, lock_count = v_new_lock_count, locked_until = v_locked_until, updated_at = now()
  WHERE key = v_user_key;

  IF v_locked_until IS NOT NULL THEN
    RETURN jsonb_build_object(
      'status', 'locked',
      'user_id', NULL,
      'must_change', false,
      'attempts_left', 0,
      'locked_until', v_locked_until
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'invalid',
    'user_id', NULL,
    'must_change', false,
    'attempts_left', GREATEST(0, 5 - v_new_failed),
    'locked_until', NULL
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_pin(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_pin(TEXT, TEXT, TEXT) TO service_role;

-- 4. set_pin & unlock_pin — service_role only
CREATE OR REPLACE FUNCTION public.set_pin(
  p_user_id UUID,
  p_pin TEXT,
  p_must_change BOOLEAN DEFAULT false
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_username TEXT;
BEGIN
  INSERT INTO public.pin_credentials (user_id, pin_hash, must_change, pin_changed_at)
  VALUES (p_user_id, extensions.crypt(p_pin, extensions.gen_salt('bf', 10)), COALESCE(p_must_change, false), now())
  ON CONFLICT (user_id) DO UPDATE SET
    pin_hash = EXCLUDED.pin_hash,
    must_change = EXCLUDED.must_change,
    pin_changed_at = now();

  SELECT username INTO v_username FROM public.profiles WHERE id = p_user_id;
  IF v_username IS NOT NULL THEN
    DELETE FROM public.pin_attempts WHERE key = 'u:' || lower(trim(v_username));
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.set_pin(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_pin(UUID, TEXT, BOOLEAN) TO service_role;

CREATE OR REPLACE FUNCTION public.unlock_pin(p_username TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM public.pin_attempts WHERE key = 'u:' || lower(trim(COALESCE(p_username, '')));
END;
$$;

REVOKE ALL ON FUNCTION public.unlock_pin(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.unlock_pin(TEXT) TO service_role;

-- 5. my_pin_status() — authenticated only
CREATE OR REPLACE FUNCTION public.my_pin_status()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (
      SELECT jsonb_build_object('has_pin', true, 'must_change', pc.must_change)
      FROM public.pin_credentials pc
      WHERE pc.user_id = auth.uid()
    ),
    jsonb_build_object('has_pin', false, 'must_change', false)
  );
$$;

REVOKE ALL ON FUNCTION public.my_pin_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_pin_status() TO authenticated;

-- 6. SECURITY FIX: extend check_profile_update() trigger
CREATE OR REPLACE FUNCTION public.check_profile_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller_role TEXT := public.current_user_role();
  v_active_owners INT;
BEGIN
  -- Allow service_role / postgres internal migrations
  IF current_user IN ('postgres', 'service_role') AND auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Non-owners cannot change role, is_active, or username (even on their own row)
  IF v_caller_role IS DISTINCT FROM 'owner' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.username IS DISTINCT FROM OLD.username THEN
      RAISE EXCEPTION 'Akses Ditolak: Hanya owner toko yang berhak mengubah role, status aktif, atau username.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- Owner cannot deactivate or demote themselves
  IF OLD.id = auth.uid() AND (NEW.role IS DISTINCT FROM 'owner' OR NEW.is_active IS NOT TRUE) THEN
    RAISE EXCEPTION 'Akses Ditolak: Owner tidak dapat menonaktifkan atau menurunkan peran akun sendiri.'
      USING ERRCODE = '42501';
  END IF;

  -- Must always have at least one active owner
  IF OLD.role = 'owner' AND OLD.is_active = true
     AND (NEW.role IS DISTINCT FROM 'owner' OR NEW.is_active IS NOT TRUE) THEN
    SELECT COUNT(*) INTO v_active_owners
    FROM public.profiles
    WHERE role = 'owner' AND is_active = true AND id <> OLD.id;

    IF v_active_owners < 1 THEN
      RAISE EXCEPTION 'Akses Ditolak: Harus selalu ada minimal satu owner aktif.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
