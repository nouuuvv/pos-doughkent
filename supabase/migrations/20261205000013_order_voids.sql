-- Prompt 19: Order Voiding, Approval Requests & Additive Finance Voids Batch

-- 1a. Extend orders.payment_status CHECK and add void metadata columns
DO $$
DECLARE
  v_conname text;
BEGIN
  SELECT conname INTO v_conname
  FROM pg_constraint
  WHERE conrelid = 'public.orders'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%payment_status%';

  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT %I', v_conname);
  END IF;
END $$;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_status_check CHECK (payment_status IN ('PAID', 'UNPAID', 'VOID')),
  ADD COLUMN IF NOT EXISTS voided_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS voided_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS void_reason text NULL,
  ADD COLUMN IF NOT EXISTS void_note text NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass AND conname = 'orders_void_note_max_length'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_void_note_max_length CHECK (void_note IS NULL OR char_length(void_note) <= 200);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS orders_voided_at_idx
  ON public.orders (voided_at DESC)
  WHERE payment_status = 'VOID';

-- 1b. Harden immutability trigger: VOID is terminal, void columns & -> VOID only inside void_order()
CREATE OR REPLACE FUNCTION public.check_order_update_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_void_in_progress boolean := current_setting('app.void_in_progress', true) = '1';
BEGIN
  IF OLD.payment_status = 'VOID' THEN
    RAISE EXCEPTION 'Transaksi yang sudah dibatalkan bersifat permanen dan tidak dapat diubah.';
  END IF;

  IF (
    NEW.payment_status = 'VOID' OR
    NEW.voided_at IS DISTINCT FROM OLD.voided_at OR
    NEW.voided_by IS DISTINCT FROM OLD.voided_by OR
    NEW.void_reason IS DISTINCT FROM OLD.void_reason OR
    NEW.void_note IS DISTINCT FROM OLD.void_note
  ) AND NOT v_void_in_progress THEN
    RAISE EXCEPTION 'Akses Ditolak: Pembatalan transaksi hanya boleh dilakukan melalui prosedur pembatalan resmi.';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id OR
     NEW.order_number IS DISTINCT FROM OLD.order_number OR
     NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key OR
     NEW.request_fingerprint IS DISTINCT FROM OLD.request_fingerprint OR
     NEW.cashier_id IS DISTINCT FROM OLD.cashier_id OR
     NEW.customer_id IS DISTINCT FROM OLD.customer_id OR
     NEW.customer_name IS DISTINCT FROM OLD.customer_name OR
     NEW.customer_phone IS DISTINCT FROM OLD.customer_phone OR
     NEW.subtotal IS DISTINCT FROM OLD.subtotal OR
     NEW.discount_type IS DISTINCT FROM OLD.discount_type OR
     NEW.discount_value IS DISTINCT FROM OLD.discount_value OR
     NEW.discount_amount IS DISTINCT FROM OLD.discount_amount OR
     NEW.tax_rate IS DISTINCT FROM OLD.tax_rate OR
     NEW.tax_amount IS DISTINCT FROM OLD.tax_amount OR
     NEW.total_amount IS DISTINCT FROM OLD.total_amount OR
     NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Akses Ditolak: Rincian transaksi dan data finansial bersifat permanen dan tidak dapat diubah.';
  END IF;

  RETURN NEW;
END;
$$;

-- 1e. Seed orders.void permission
INSERT INTO public.role_permissions (role, permission, allowed)
VALUES
  ('manager', 'orders.void', true),
  ('cashier', 'orders.void', false)
ON CONFLICT (role, permission) DO NOTHING;

-- 1c. void_order RPC
CREATE OR REPLACE FUNCTION public.void_order(
  p_order_id uuid,
  p_reason text,
  p_note text DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders;
  v_clean_note text := NULLIF(trim(COALESCE(p_note, '')), '');
BEGIN
  IF NOT public.has_permission('orders.void') THEN
    RAISE EXCEPTION 'Anda tidak memiliki izin untuk membatalkan transaksi.';
  END IF;

  IF p_reason NOT IN ('SALAH_INPUT', 'PELANGGAN_BATAL', 'SALAH_PEMBAYARAN', 'UJI_COBA', 'LAINNYA') THEN
    RAISE EXCEPTION 'Alasan pembatalan tidak valid.';
  END IF;

  IF p_reason = 'LAINNYA' AND v_clean_note IS NULL THEN
    RAISE EXCEPTION 'Catatan wajib diisi untuk alasan Lainnya.';
  END IF;

  IF v_clean_note IS NOT NULL AND char_length(v_clean_note) > 200 THEN
    RAISE EXCEPTION 'Catatan maksimal 200 karakter.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaksi tidak ditemukan.';
  END IF;

  -- Idempotent: already VOID returns existing row
  IF v_order.payment_status = 'VOID' THEN
    RETURN v_order;
  END IF;

  PERFORM set_config('app.void_in_progress', '1', true);

  UPDATE public.orders
  SET
    payment_status = 'VOID',
    voided_at = now(),
    voided_by = auth.uid(),
    void_reason = p_reason,
    void_note = v_clean_note,
    updated_at = now()
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.audit_logs (actor_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'order_voided',
    'order',
    v_order.id::text,
    jsonb_build_object(
      'order_number', v_order.order_number,
      'reason', p_reason,
      'total_amount', v_order.total_amount
    )
  );

  RETURN v_order;
END;
$$;

REVOKE ALL ON FUNCTION public.void_order(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.void_order(uuid, text, text) TO authenticated;

-- 1d. order_void_requests table & RPCs
CREATE TABLE IF NOT EXISTS public.order_void_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('SALAH_INPUT', 'PELANGGAN_BATAL', 'SALAH_PEMBAYARAN', 'UJI_COBA', 'LAINNYA')),
  note text NULL CHECK (note IS NULL OR char_length(note) <= 200),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  resolved_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS order_void_requests_one_pending_per_order
  ON public.order_void_requests (order_id)
  WHERE status = 'PENDING';

ALTER TABLE public.order_void_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.order_void_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.order_void_requests TO authenticated;

DROP POLICY IF EXISTS order_void_requests_select ON public.order_void_requests;
CREATE POLICY order_void_requests_select
  ON public.order_void_requests
  FOR SELECT
  TO authenticated
  USING (
    requested_by = (SELECT auth.uid())
    OR public.has_permission('orders.void')
  );

CREATE OR REPLACE FUNCTION public.request_void(
  p_order_id uuid,
  p_reason text,
  p_note text DEFAULT NULL
)
RETURNS public.order_void_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders;
  v_req public.order_void_requests;
  v_clean_note text := NULLIF(trim(COALESCE(p_note, '')), '');
BEGIN
  IF p_reason NOT IN ('SALAH_INPUT', 'PELANGGAN_BATAL', 'SALAH_PEMBAYARAN', 'UJI_COBA', 'LAINNYA') THEN
    RAISE EXCEPTION 'Alasan pembatalan tidak valid.';
  END IF;
  IF p_reason = 'LAINNYA' AND v_clean_note IS NULL THEN
    RAISE EXCEPTION 'Catatan wajib diisi untuk alasan Lainnya.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaksi tidak ditemukan.';
  END IF;
  IF v_order.payment_status = 'VOID' THEN
    RAISE EXCEPTION 'Transaksi sudah dibatalkan.';
  END IF;
  IF v_order.cashier_id IS DISTINCT FROM auth.uid() AND NOT public.has_permission('orders.void') THEN
    RAISE EXCEPTION 'Anda hanya dapat mengajukan pembatalan untuk transaksi Anda sendiri.';
  END IF;

  INSERT INTO public.order_void_requests (order_id, requested_by, reason, note, status)
  VALUES (p_order_id, auth.uid(), p_reason, v_clean_note, 'PENDING')
  RETURNING * INTO v_req;

  INSERT INTO public.audit_logs (actor_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'order_void_requested',
    'order',
    v_order.id::text,
    jsonb_build_object('order_number', v_order.order_number, 'reason', p_reason)
  );

  RETURN v_req;
END;
$$;

REVOKE ALL ON FUNCTION public.request_void(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_void(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.approve_void(p_request_id uuid)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_req public.order_void_requests;
  v_order public.orders;
BEGIN
  IF NOT public.has_permission('orders.void') THEN
    RAISE EXCEPTION 'Anda tidak memiliki izin untuk menyetujui pembatalan.';
  END IF;

  SELECT * INTO v_req FROM public.order_void_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR v_req.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Permintaan pembatalan tidak ditemukan atau sudah diproses.';
  END IF;

  IF v_req.requested_by = auth.uid() THEN
    RAISE EXCEPTION 'Anda tidak dapat menyetujui permintaan pembatalan Anda sendiri.';
  END IF;

  v_order := public.void_order(v_req.order_id, v_req.reason, v_req.note);

  UPDATE public.order_void_requests
  SET status = 'APPROVED', resolved_by = auth.uid(), resolved_at = now()
  WHERE id = p_request_id;

  INSERT INTO public.audit_logs (actor_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'order_void_approved',
    'order',
    v_order.id::text,
    jsonb_build_object('order_number', v_order.order_number, 'reason', v_req.reason)
  );

  RETURN v_order;
END;
$$;

REVOKE ALL ON FUNCTION public.approve_void(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_void(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.reject_void(
  p_request_id uuid,
  p_note text DEFAULT NULL
)
RETURNS public.order_void_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_req public.order_void_requests;
  v_order_num text;
BEGIN
  IF NOT public.has_permission('orders.void') THEN
    RAISE EXCEPTION 'Anda tidak memiliki izin untuk menolak pembatalan.';
  END IF;

  SELECT * INTO v_req FROM public.order_void_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR v_req.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Permintaan pembatalan tidak ditemukan atau sudah diproses.';
  END IF;

  SELECT order_number INTO v_order_num FROM public.orders WHERE id = v_req.order_id;

  UPDATE public.order_void_requests
  SET status = 'REJECTED', resolved_by = auth.uid(), resolved_at = now(), note = COALESCE(NULLIF(trim(COALESCE(p_note, '')), ''), note)
  WHERE id = p_request_id
  RETURNING * INTO v_req;

  INSERT INTO public.audit_logs (actor_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'order_void_rejected',
    'order',
    v_req.order_id::text,
    jsonb_build_object('order_number', v_order_num)
  );

  RETURN v_req;
END;
$$;

REVOKE ALL ON FUNCTION public.reject_void(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_void(uuid, text) TO authenticated;

-- 1f. Additive Finance Voids Batch RPC (service_role only; no PII/notes)
CREATE OR REPLACE FUNCTION public.get_finance_voids_batch(
  p_from timestamptz DEFAULT NULL,
  p_to timestamptz DEFAULT NULL,
  p_limit int DEFAULT 50,
  p_cursor_voided_at timestamptz DEFAULT NULL,
  p_cursor_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  order_number text,
  total_amount numeric,
  voided_at timestamptz,
  void_reason text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    o.id,
    o.order_number,
    o.total_amount,
    o.voided_at,
    o.void_reason
  FROM public.orders o
  WHERE o.payment_status = 'VOID'
    AND o.voided_at IS NOT NULL
    AND (p_from IS NULL OR o.voided_at >= p_from)
    AND (p_to IS NULL OR o.voided_at <= p_to)
    AND (
      p_cursor_voided_at IS NULL
      OR o.voided_at > p_cursor_voided_at
      OR (o.voided_at = p_cursor_voided_at AND o.id > p_cursor_id)
    )
  ORDER BY o.voided_at ASC, o.id ASC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50), 200));
$$;

REVOKE ALL ON FUNCTION public.get_finance_voids_batch(timestamptz, timestamptz, int, timestamptz, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_finance_voids_batch(timestamptz, timestamptz, int, timestamptz, uuid) TO service_role;
