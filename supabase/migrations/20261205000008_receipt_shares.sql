-- Prompt 15: Public Receipt Shares & WhatsApp Link Setting

CREATE TABLE IF NOT EXISTS public.receipt_shares (
  token text PRIMARY KEY,
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz NULL
);

ALTER TABLE public.receipt_shares ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.receipt_shares FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_receipt_share(
  p_order_id uuid,
  p_created_by uuid DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_existing text;
  v_token text;
BEGIN
  -- Idempotent: return existing active token if present
  SELECT token INTO v_existing
  FROM public.receipt_shares
  WHERE order_id = p_order_id
    AND revoked_at IS NULL;

  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  -- Generate 22-char URL-safe base64url token from 16 random bytes
  v_token := rtrim(
    translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'),
    '='
  );

  INSERT INTO public.receipt_shares (token, order_id, created_by, revoked_at)
  VALUES (v_token, p_order_id, p_created_by, NULL)
  ON CONFLICT (order_id) DO UPDATE
    SET token = EXCLUDED.token,
        created_by = EXCLUDED.created_by,
        created_at = now(),
        revoked_at = NULL
  RETURNING token INTO v_token;

  RETURN v_token;
END;
$$;

REVOKE ALL ON FUNCTION public.create_receipt_share(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_receipt_share(uuid, uuid) TO service_role;
