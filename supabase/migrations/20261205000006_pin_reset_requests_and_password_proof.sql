-- ==============================================================================
-- Migration: 20261205000006_pin_reset_requests_and_password_proof.sql
-- Purpose  : profiles.has_password, pin_reset_requests table + RLS,
--            staff.reset_pin permission, and throttle/hash helpers.
-- ==============================================================================

-- 1. profiles.has_password (existing accounts default true)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS has_password BOOLEAN NOT NULL DEFAULT true;

-- 2. Add staff.reset_pin permission
INSERT INTO public.role_permissions (role, permission, allowed) VALUES
  ('manager', 'staff.reset_pin', true),
  ('cashier', 'staff.reset_pin', false)
ON CONFLICT (role, permission) DO NOTHING;

-- 3. pin_reset_requests table
CREATE TABLE IF NOT EXISTS public.pin_reset_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'dismissed', 'expired')),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS pin_reset_requests_one_pending_per_user
  ON public.pin_reset_requests (user_id)
  WHERE status = 'pending';

ALTER TABLE public.pin_reset_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.pin_reset_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.pin_reset_requests TO authenticated;

DROP POLICY IF EXISTS "Owner and authorized managers can view pin reset requests" ON public.pin_reset_requests;
CREATE POLICY "Owner and authorized managers can view pin reset requests"
  ON public.pin_reset_requests FOR SELECT
  TO authenticated
  USING (
    public.current_user_role() = 'owner'
    OR (
      public.has_permission('staff.reset_pin')
      AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = user_id AND p.role = 'cashier'
      )
    )
  );

-- 4. Generic throttle helper reusing pin_attempts (service_role only)
CREATE OR REPLACE FUNCTION public.check_and_bump_throttle(
  p_key TEXT,
  p_limit INT,
  p_window_mins INT,
  p_lock_mins INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row public.pin_attempts%ROWTYPE;
BEGIN
  INSERT INTO public.pin_attempts (key) VALUES (p_key) ON CONFLICT (key) DO NOTHING;
  SELECT * INTO v_row FROM public.pin_attempts WHERE key = p_key FOR UPDATE;

  IF v_row.locked_until IS NOT NULL AND v_row.locked_until > now() THEN
    RETURN jsonb_build_object('allowed', false, 'locked_until', v_row.locked_until);
  END IF;

  IF v_row.updated_at < now() - make_interval(mins => p_window_mins) THEN
    v_row.failed := 0;
    v_row.locked_until := NULL;
  END IF;

  v_row.failed := v_row.failed + 1;
  IF v_row.failed > p_limit THEN
    v_row.locked_until := now() + make_interval(mins => p_lock_mins);
    UPDATE public.pin_attempts
    SET failed = v_row.failed, locked_until = v_row.locked_until, updated_at = now()
    WHERE key = p_key;
    RETURN jsonb_build_object('allowed', false, 'locked_until', v_row.locked_until);
  END IF;

  UPDATE public.pin_attempts
  SET failed = v_row.failed, locked_until = NULL, updated_at = now()
  WHERE key = p_key;

  RETURN jsonb_build_object('allowed', true, 'remaining', GREATEST(0, p_limit - v_row.failed));
END;
$$;

REVOKE ALL ON FUNCTION public.check_and_bump_throttle(TEXT, INT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_bump_throttle(TEXT, INT, INT, INT) TO service_role;

CREATE OR REPLACE FUNCTION public.clear_throttle(p_key TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM public.pin_attempts WHERE key = p_key;
END;
$$;

REVOKE ALL ON FUNCTION public.clear_throttle(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clear_throttle(TEXT) TO service_role;

-- 5. Compare candidate PIN against stored hash without exposing hash (service_role only)
CREATE OR REPLACE FUNCTION public.is_same_pin(p_user_id UUID, p_pin TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
  SELECT COALESCE(
    (
      SELECT extensions.crypt(p_pin, pc.pin_hash) = pc.pin_hash
      FROM public.pin_credentials pc
      WHERE pc.user_id = p_user_id
    ),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.is_same_pin(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_same_pin(UUID, TEXT) TO service_role;
