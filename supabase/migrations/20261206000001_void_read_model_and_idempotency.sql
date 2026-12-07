-- Prompt 18c: Reliable Void Read Model, Idempotent request_void, Withdraw & Remind

ALTER TABLE public.order_void_requests
  ADD COLUMN IF NOT EXISTS reminded_at timestamptz NULL;

-- 1. Single reliable detail loader (by request_id or order_id)
CREATE OR REPLACE FUNCTION public.get_void_request_detail(
  p_request_id uuid DEFAULT NULL,
  p_order_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_req public.order_void_requests;
  v_order public.orders;
  v_items jsonb;
  v_requester_name text;
  v_resolver_name text;
  v_cashier_name text;
BEGIN
  IF p_request_id IS NOT NULL THEN
    SELECT * INTO v_req FROM public.order_void_requests WHERE id = p_request_id;
  ELSIF p_order_id IS NOT NULL THEN
    SELECT * INTO v_req
    FROM public.order_void_requests
    WHERE order_id = p_order_id
    ORDER BY (status = 'PENDING') DESC, created_at DESC
    LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_req.requested_by IS DISTINCT FROM auth.uid() AND NOT public.has_permission('orders.void') THEN
    RAISE EXCEPTION 'NO_ACCESS: Anda tidak punya akses ke permintaan ini.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = v_req.order_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'name', oi.product_name,
        'quantity', oi.quantity,
        'subtotal', oi.subtotal
      )
    ),
    '[]'::jsonb
  ) INTO v_items
  FROM public.order_items oi
  WHERE oi.order_id = v_order.id;

  SELECT COALESCE(NULLIF(trim(full_name), ''), CASE role WHEN 'owner' THEN 'Owner' WHEN 'manager' THEN 'Manajer' ELSE 'Kasir' END)
  INTO v_requester_name
  FROM public.profiles WHERE id = v_req.requested_by;

  IF v_req.resolved_by IS NOT NULL THEN
    SELECT COALESCE(NULLIF(trim(full_name), ''), CASE role WHEN 'owner' THEN 'Owner' WHEN 'manager' THEN 'Manajer' ELSE 'Kasir' END)
    INTO v_resolver_name
    FROM public.profiles WHERE id = v_req.resolved_by;
  END IF;

  IF v_order.cashier_id IS NOT NULL THEN
    SELECT COALESCE(NULLIF(trim(full_name), ''), CASE role WHEN 'owner' THEN 'Owner' WHEN 'manager' THEN 'Manajer' ELSE 'Kasir' END)
    INTO v_cashier_name
    FROM public.profiles WHERE id = v_order.cashier_id;
  END IF;

  RETURN jsonb_build_object(
    'request', jsonb_build_object(
      'id', v_req.id,
      'order_id', v_req.order_id,
      'status', v_req.status,
      'reason', v_req.reason,
      'note', v_req.note,
      'requested_by', v_req.requested_by,
      'requester_name', COALESCE(v_requester_name, 'Kasir'),
      'created_at', v_req.created_at,
      'reminded_at', v_req.reminded_at
    ),
    'order', jsonb_build_object(
      'id', v_order.id,
      'order_number', v_order.order_number,
      'created_at', v_order.created_at,
      'customer_name', COALESCE(v_order.customer_name, 'Tamu'),
      'cashier_name', COALESCE(v_cashier_name, 'Kasir'),
      'payment_method', COALESCE(v_order.payment_method_label, v_order.payment_method, 'Tunai'),
      'payment_status', v_order.payment_status,
      'total_amount', v_order.total_amount
    ),
    'items', v_items,
    'resolution', jsonb_build_object(
      'resolved_by_name', v_resolver_name,
      'resolved_at', v_req.resolved_at,
      'note', v_req.note
    ),
    'order_already_void', (v_order.payment_status = 'VOID')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_void_request_detail(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_void_request_detail(uuid, uuid) TO authenticated;

-- 2. Scoped list_void_requests (approvers see all, cashiers see own)
CREATE OR REPLACE FUNCTION public.list_void_requests(p_status text DEFAULT 'PENDING')
RETURNS TABLE (
  id uuid,
  order_id uuid,
  order_number text,
  total_amount numeric,
  requested_by uuid,
  requester_name text,
  reason text,
  note text,
  status text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_can_void boolean := public.has_permission('orders.void');
BEGIN
  RETURN QUERY
  SELECT
    r.id,
    r.order_id,
    o.order_number,
    o.total_amount,
    r.requested_by,
    COALESCE(NULLIF(trim(p.full_name), ''), CASE p.role WHEN 'owner' THEN 'Owner' WHEN 'manager' THEN 'Manajer' ELSE 'Kasir' END)::text AS requester_name,
    r.reason,
    r.note,
    r.status,
    r.created_at
  FROM public.order_void_requests r
  INNER JOIN public.orders o ON o.id = r.order_id
  LEFT JOIN public.profiles p ON p.id = r.requested_by
  WHERE (p_status IS NULL OR r.status = p_status)
    AND (v_can_void OR r.requested_by = auth.uid())
  ORDER BY r.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_void_requests(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_void_requests(text) TO authenticated;

-- 3. Idempotent request_void (returns existing PENDING for same user; friendly error if another user)
DROP FUNCTION IF EXISTS public.request_void(uuid, text, text);
CREATE OR REPLACE FUNCTION public.request_void(
  p_order_id uuid,
  p_reason text,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders;
  v_existing public.order_void_requests;
  v_other_name text;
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

  SELECT * INTO v_existing
  FROM public.order_void_requests
  WHERE order_id = p_order_id AND status = 'PENDING';

  IF FOUND THEN
    IF v_existing.requested_by = auth.uid() THEN
      RETURN jsonb_build_object(
        'id', v_existing.id,
        'order_id', v_existing.order_id,
        'status', v_existing.status,
        'already_pending', true
      );
    ELSE
      SELECT COALESCE(NULLIF(trim(full_name), ''), 'staf lain') INTO v_other_name
      FROM public.profiles WHERE id = v_existing.requested_by;
      RAISE EXCEPTION 'Sudah ada pengajuan dari % untuk transaksi ini.', COALESCE(v_other_name, 'staf lain');
    END IF;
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

  RETURN jsonb_build_object(
    'id', v_req.id,
    'order_id', v_req.order_id,
    'status', v_req.status,
    'already_pending', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.request_void(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_void(uuid, text, text) TO authenticated;

-- 4. Withdraw & Remind RPCs
CREATE OR REPLACE FUNCTION public.withdraw_void_request(p_request_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_req public.order_void_requests;
BEGIN
  SELECT * INTO v_req FROM public.order_void_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR v_req.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Pengajuan tidak ditemukan atau sudah diproses.';
  END IF;
  IF v_req.requested_by IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Hanya pengaju yang dapat menarik pengajuan ini.';
  END IF;

  DELETE FROM public.order_void_requests WHERE id = p_request_id;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.withdraw_void_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.withdraw_void_request(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.remind_void_request(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_req public.order_void_requests;
  v_order public.orders;
  v_retry int;
BEGIN
  SELECT * INTO v_req FROM public.order_void_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR v_req.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Pengajuan tidak ditemukan atau sudah diproses.';
  END IF;
  IF v_req.requested_by IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Hanya pengaju yang dapat mengirim pengingat.';
  END IF;

  IF v_req.reminded_at IS NOT NULL AND v_req.reminded_at > now() - interval '10 minutes' THEN
    v_retry := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_req.reminded_at + interval '10 minutes' - now())))::int);
    RETURN jsonb_build_object('allowed', false, 'retry_after_seconds', v_retry);
  END IF;

  UPDATE public.order_void_requests SET reminded_at = now() WHERE id = p_request_id;
  SELECT * INTO v_order FROM public.orders WHERE id = v_req.order_id;

  RETURN jsonb_build_object(
    'allowed', true,
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'total_amount', v_order.total_amount,
    'reason', v_req.reason
  );
END;
$$;

REVOKE ALL ON FUNCTION public.remind_void_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remind_void_request(uuid) TO authenticated;
