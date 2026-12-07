-- API Keys & Request Log for Finance Integration
CREATE TABLE IF NOT EXISTS public.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 50),
  key_prefix text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  scopes text[] NOT NULL CHECK (cardinality(scopes) > 0),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'REVOKED')),
  expires_at timestamptz NULL,
  ip_allowlist text[] NULL,
  rate_limit_per_min int NOT NULL DEFAULT 60 CHECK (rate_limit_per_min BETWEEN 10 AND 600),
  created_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz NULL,
  last_used_ip text NULL,
  request_count bigint NOT NULL DEFAULT 0,
  revoked_at timestamptz NULL,
  rotated_from uuid NULL REFERENCES public.api_keys(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.api_key_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_id uuid NULL REFERENCES public.api_keys(id) ON DELETE SET NULL,
  at timestamptz NOT NULL DEFAULT now(),
  path text NOT NULL,
  status_code int NOT NULL,
  error_code text NULL,
  ip text NULL,
  duration_ms int NOT NULL DEFAULT 0,
  request_id text NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_api_key_requests_at ON public.api_key_requests (at DESC);
CREATE INDEX IF NOT EXISTS idx_api_key_requests_key_id_at ON public.api_key_requests (key_id, at DESC);

ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_key_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.api_keys FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.api_key_requests FROM PUBLIC, anon, authenticated;

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS integration_legacy_key_enabled boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.authenticate_api_key(
  p_key_hash text,
  p_ip text,
  p_scope text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_key public.api_keys;
BEGIN
  SELECT * INTO v_key FROM public.api_keys WHERE key_hash = p_key_hash;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  IF v_key.status = 'REVOKED' THEN
    RETURN jsonb_build_object('ok', false, 'key_id', v_key.id, 'reason', 'revoked');
  END IF;

  IF v_key.status = 'SUSPENDED' THEN
    RETURN jsonb_build_object('ok', false, 'key_id', v_key.id, 'reason', 'suspended');
  END IF;

  IF v_key.expires_at IS NOT NULL AND v_key.expires_at <= now() THEN
    RETURN jsonb_build_object(
      'ok', false,
      'key_id', v_key.id,
      'expires_at', v_key.expires_at,
      'reason', 'expired'
    );
  END IF;

  IF v_key.ip_allowlist IS NOT NULL AND cardinality(v_key.ip_allowlist) > 0 THEN
    IF p_ip IS NULL OR NOT (p_ip = ANY(v_key.ip_allowlist)) THEN
      RETURN jsonb_build_object('ok', false, 'key_id', v_key.id, 'reason', 'ip_not_allowed');
    END IF;
  END IF;

  IF p_scope IS NOT NULL AND NOT (p_scope = ANY(v_key.scopes)) THEN
    RETURN jsonb_build_object('ok', false, 'key_id', v_key.id, 'reason', 'insufficient_scope');
  END IF;

  IF v_key.last_used_at IS NULL OR v_key.last_used_at <= now() - interval '1 minute' THEN
    UPDATE public.api_keys
    SET last_used_at = now(),
        last_used_ip = p_ip,
        request_count = request_count + 1
    WHERE id = v_key.id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'key_id', v_key.id,
    'key_name', v_key.name,
    'rate_limit', v_key.rate_limit_per_min,
    'reason', null
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.log_api_request(
  p_key_id uuid,
  p_path text,
  p_status_code int,
  p_error_code text,
  p_ip text,
  p_duration_ms int,
  p_request_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.api_key_requests (
    key_id, path, status_code, error_code, ip, duration_ms, request_id
  )
  VALUES (
    p_key_id, p_path, p_status_code, p_error_code, p_ip, GREATEST(0, COALESCE(p_duration_ms, 0)), p_request_id
  );

  DELETE FROM public.api_key_requests
  WHERE id IN (
    SELECT id FROM public.api_key_requests
    WHERE at < now() - interval '30 days'
    ORDER BY at ASC
    LIMIT 100
  );
END;
$$;

REVOKE ALL ON FUNCTION public.authenticate_api_key(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.authenticate_api_key(text, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.log_api_request(uuid, text, int, text, text, int, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_api_request(uuid, text, int, text, text, int, text) TO service_role;
