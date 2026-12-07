ALTER TABLE public.api_key_requests
  ADD COLUMN IF NOT EXISTS error_detail text NULL;

CREATE OR REPLACE FUNCTION public.log_api_request(
  p_key_id uuid,
  p_path text,
  p_status_code int,
  p_error_code text,
  p_ip text,
  p_duration_ms int,
  p_request_id text,
  p_error_detail text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.api_key_requests (
    key_id, path, status_code, error_code, error_detail, ip, duration_ms, request_id
  )
  VALUES (
    p_key_id,
    p_path,
    p_status_code,
    p_error_code,
    CASE WHEN p_error_detail IS NOT NULL THEN left(p_error_detail, 256) ELSE NULL END,
    p_ip,
    GREATEST(0, COALESCE(p_duration_ms, 0)),
    p_request_id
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

REVOKE ALL ON FUNCTION public.log_api_request(uuid, text, int, text, text, int, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_api_request(uuid, text, int, text, text, int, text, text) TO service_role;
