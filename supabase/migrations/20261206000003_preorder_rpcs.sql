-- Prompt 21 (Part 2): Pre-Order RPCs

CREATE OR REPLACE FUNCTION public.create_preorder(
  p_idempotency_key text,
  p_customer_id uuid,
  p_items jsonb,
  p_handover_type text,
  p_scheduled_at timestamptz,
  p_address text DEFAULT NULL,
  p_map_url text DEFAULT NULL,
  p_delivery_note text DEFAULT NULL,
  p_delivery_fee numeric DEFAULT 0,
  p_discount_type text DEFAULT 'NONE',
  p_discount_value numeric DEFAULT 0,
  p_tax_rate numeric DEFAULT 0,
  p_notes text DEFAULT NULL,
  p_save_address boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing public.orders;
  v_fingerprint text;
  v_cust public.customers;
  v_item jsonb;
  v_prod public.products;
  v_qty int;
  v_subtotal numeric(12,2) := 0;
  v_fee numeric(12,2) := GREATEST(0, COALESCE(p_delivery_fee, 0));
  v_discount_amount numeric(12,2) := 0;
  v_tax_base numeric(12,2) := 0;
  v_tax_amount numeric(12,2) := 0;
  v_total numeric(12,2) := 0;
  v_order_num text;
  v_order public.orders;
  v_cfg jsonb;
  v_daily_cap int := 0;
  v_min_lead int := 0;
  v_day_count int := 0;
  v_warnings jsonb := '[]'::jsonb;
BEGIN
  IF NOT public.has_permission('pos.preorder') THEN
    RAISE EXCEPTION 'Anda tidak memiliki izin untuk membuat pre-order.';
  END IF;

  IF p_idempotency_key IS NULL OR trim(p_idempotency_key) = '' THEN
    RAISE EXCEPTION 'Idempotency key wajib diisi.';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Minimal 1 produk wajib dipilih.';
  END IF;

  v_fingerprint := md5(
    COALESCE(p_customer_id::text, '') || '|' ||
    COALESCE(p_items::text, '') || '|' ||
    COALESCE(p_handover_type, '') || '|' ||
    COALESCE(p_scheduled_at::text, '') || '|' ||
    COALESCE(v_fee::text, '0')
  );

  SELECT * INTO v_existing FROM public.orders WHERE idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF v_existing.request_fingerprint IS DISTINCT FROM v_fingerprint THEN
      RAISE EXCEPTION 'Idempotency key sudah digunakan untuk data pre-order yang berbeda.';
    END IF;
    RETURN jsonb_build_object('order', to_jsonb(v_existing), 'replayed', true, 'warnings', '[]'::jsonb);
  END IF;

  SELECT * INTO v_cust FROM public.customers WHERE id = p_customer_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pelanggan wajib dipilih untuk pre-order.';
  END IF;

  -- Compute items subtotal using snapshotted product prices
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := COALESCE((v_item->>'quantity')::int, 0);
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Jumlah produk harus lebih dari 0.';
    END IF;
    SELECT * INTO v_prod FROM public.products WHERE id = (v_item->>'product_id')::uuid;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produk tidak ditemukan.';
    END IF;
    v_subtotal := v_subtotal + (v_prod.price * v_qty);
  END LOOP;

  IF p_discount_type = 'PERCENT' THEN
    v_discount_amount := ROUND(v_subtotal * LEAST(100, GREATEST(0, COALESCE(p_discount_value, 0))) / 100.0, 2);
  ELSIF p_discount_type = 'FIXED' THEN
    v_discount_amount := LEAST(v_subtotal, GREATEST(0, COALESCE(p_discount_value, 0)));
  END IF;

  v_tax_base := GREATEST(0, v_subtotal - v_discount_amount);
  v_tax_amount := ROUND(v_tax_base * GREATEST(0, COALESCE(p_tax_rate, 0)) / 100.0, 2);
  v_total := v_tax_base + v_tax_amount + v_fee;

  v_order_num := '#PO-' || to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYYMMDD') || '-' ||
    lpad((floor(random() * 9000 + 1000))::int::text, 4, '0');

  INSERT INTO public.orders (
    order_number, idempotency_key, request_fingerprint, cashier_id,
    customer_id, customer_name, customer_phone,
    subtotal, discount_type, discount_value, discount_amount,
    tax_rate, tax_amount, total_amount,
    payment_status, production_status, notes,
    fulfillment_type, handover_type, scheduled_at,
    delivery_address, delivery_map_url, delivery_note, fulfillment_status
  )
  VALUES (
    v_order_num, p_idempotency_key, v_fingerprint, auth.uid(),
    v_cust.id, v_cust.name, v_cust.phone,
    v_subtotal, COALESCE(p_discount_type, 'NONE'), COALESCE(p_discount_value, 0), v_discount_amount,
    COALESCE(p_tax_rate, 0), v_tax_amount, v_total,
    'UNPAID', 'PENDING', NULLIF(trim(COALESCE(p_notes, '')), ''),
    'PREORDER', p_handover_type, p_scheduled_at,
    NULLIF(trim(COALESCE(p_address, '')), ''),
    NULLIF(trim(COALESCE(p_map_url, '')), ''),
    NULLIF(trim(COALESCE(p_delivery_note, '')), ''),
    'BARU'
  )
  RETURNING * INTO v_order;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := (v_item->>'quantity')::int;
    SELECT * INTO v_prod FROM public.products WHERE id = (v_item->>'product_id')::uuid;
    INSERT INTO public.order_items (order_id, product_id, product_name, unit_price, quantity, subtotal, item_type)
    VALUES (v_order.id, v_prod.id, v_prod.name, v_prod.price, v_qty, v_prod.price * v_qty, 'PRODUCT');
  END LOOP;

  IF v_fee > 0 THEN
    INSERT INTO public.order_items (order_id, product_id, product_name, unit_price, quantity, subtotal, item_type)
    VALUES (v_order.id, NULL, 'Ongkos Kirim', v_fee, 1, v_fee, 'DELIVERY_FEE');
  END IF;

  IF p_save_address AND NULLIF(trim(COALESCE(p_address, '')), '') IS NOT NULL THEN
    UPDATE public.customers SET address = trim(p_address), updated_at = now() WHERE id = v_cust.id;
  END IF;

  -- Soft warnings (never errors)
  SELECT preorder_config INTO v_cfg FROM public.store_settings LIMIT 1;
  v_daily_cap := COALESCE((v_cfg->>'daily_capacity')::int, 0);
  v_min_lead := COALESCE((v_cfg->>'min_lead_hours')::int, 0);

  IF v_daily_cap > 0 THEN
    SELECT count(*) INTO v_day_count
    FROM public.orders
    WHERE fulfillment_type = 'PREORDER'
      AND payment_status <> 'VOID'
      AND (scheduled_at AT TIME ZONE 'Asia/Jakarta')::date = (p_scheduled_at AT TIME ZONE 'Asia/Jakarta')::date;
    IF v_day_count > v_daily_cap THEN
      v_warnings := v_warnings || jsonb_build_array('capacity_exceeded');
    END IF;
  END IF;

  IF v_min_lead > 0 AND p_scheduled_at < now() + make_interval(hours => v_min_lead) THEN
    v_warnings := v_warnings || jsonb_build_array('lead_time_short');
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'preorder_created',
    'order',
    v_order.id::text,
    jsonb_build_object('order_number', v_order.order_number, 'total_amount', v_order.total_amount)
  );

  RETURN jsonb_build_object('order', to_jsonb(v_order), 'replayed', false, 'warnings', v_warnings);
END;
$$;

REVOKE ALL ON FUNCTION public.create_preorder(text, uuid, jsonb, text, timestamptz, text, text, text, numeric, text, numeric, numeric, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_preorder(text, uuid, jsonb, text, timestamptz, text, text, text, numeric, text, numeric, numeric, text, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_fulfillment_status(
  p_order_id uuid,
  p_new_status text,
  p_allow_unpaid boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders;
  v_ok boolean := false;
BEGIN
  IF NOT public.has_permission('preorders.manage') THEN
    RAISE EXCEPTION 'Anda tidak memiliki izin untuk mengubah status pre-order.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;
  IF v_order.payment_status = 'VOID' THEN
    RAISE EXCEPTION 'Pesanan yang sudah dibatalkan tidak dapat diubah statusnya.';
  END IF;
  IF v_order.fulfillment_status = p_new_status THEN
    RETURN to_jsonb(v_order);
  END IF;

  -- Allowed forward & 1-step-back transitions
  v_ok := (
    (v_order.fulfillment_status = 'BARU' AND p_new_status = 'DIPRODUKSI') OR
    (v_order.fulfillment_status = 'DIPRODUKSI' AND p_new_status IN ('BARU', 'SIAP')) OR
    (v_order.fulfillment_status = 'SIAP' AND p_new_status IN ('DIPRODUKSI', 'SELESAI')) OR
    (v_order.fulfillment_status = 'SIAP' AND p_new_status = 'DIKIRIM' AND v_order.handover_type = 'ANTAR') OR
    (v_order.fulfillment_status = 'DIKIRIM' AND p_new_status IN ('SIAP', 'SELESAI')) OR
    (v_order.fulfillment_status = 'SELESAI' AND p_new_status IN ('SIAP', 'DIKIRIM'))
  );

  IF NOT v_ok THEN
    RAISE EXCEPTION 'Perubahan status dari % ke % tidak diizinkan.', v_order.fulfillment_status, p_new_status;
  END IF;

  IF p_new_status = 'SELESAI' AND v_order.payment_status <> 'PAID' AND NOT p_allow_unpaid THEN
    RAISE EXCEPTION 'Pesanan belum dibayar. Konfirmasi selesai tanpa pembayaran atau catat pembayaran terlebih dahulu.';
  END IF;

  PERFORM set_config('app.preorder_op', '1', true);

  UPDATE public.orders
  SET fulfillment_status = p_new_status, updated_at = now()
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.audit_logs (actor_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    CASE WHEN p_new_status = 'SELESAI' AND v_order.payment_status <> 'PAID'
      THEN 'preorder_completed_unpaid'
      ELSE 'preorder_status_changed'
    END,
    'order',
    v_order.id::text,
    jsonb_build_object('order_number', v_order.order_number, 'status', p_new_status)
  );

  RETURN to_jsonb(v_order);
END;
$$;

REVOKE ALL ON FUNCTION public.set_fulfillment_status(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_fulfillment_status(uuid, text, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.settle_order(
  p_order_id uuid,
  p_idempotency_key text,
  p_method text,
  p_cash_received numeric DEFAULT NULL,
  p_mark_done boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.orders;
  v_existing_pay public.payments;
  v_change numeric(12,2) := 0;
  v_label text;
BEGIN
  IF NOT public.has_permission('preorders.manage') THEN
    RAISE EXCEPTION 'Anda tidak memiliki izin untuk mencatat pelunasan pre-order.';
  END IF;

  SELECT * INTO v_existing_pay FROM public.payments WHERE idempotency_key = p_idempotency_key;
  IF FOUND THEN
    SELECT * INTO v_order FROM public.orders WHERE id = v_existing_pay.order_id;
    RETURN jsonb_build_object('order', to_jsonb(v_order), 'payment', to_jsonb(v_existing_pay), 'replayed', true);
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;
  IF v_order.payment_status = 'VOID' THEN
    RAISE EXCEPTION 'Pesanan yang sudah dibatalkan tidak dapat dilunasi.';
  END IF;
  IF v_order.payment_status = 'PAID' THEN
    RETURN jsonb_build_object('order', to_jsonb(v_order), 'replayed', true);
  END IF;

  IF p_method = 'TUNAI' THEN
    IF p_cash_received IS NULL OR p_cash_received < v_order.total_amount THEN
      RAISE EXCEPTION 'Nominal tunai kurang dari total transaksi.';
    END IF;
    v_change := p_cash_received - v_order.total_amount;
    v_label := 'Tunai';
  ELSE
    v_label := p_method;
  END IF;

  INSERT INTO public.payments (
    order_id, cashier_id, payment_method, payment_method_label,
    amount, cash_received, change_amount, paid_at, idempotency_key
  )
  VALUES (
    v_order.id, auth.uid(), p_method, v_label,
    v_order.total_amount, p_cash_received, v_change, now(), p_idempotency_key
  )
  RETURNING * INTO v_existing_pay;

  PERFORM set_config('app.preorder_op', '1', true);

  UPDATE public.orders
  SET
    payment_status = 'PAID',
    fulfillment_status = CASE WHEN p_mark_done THEN 'SELESAI' ELSE fulfillment_status END,
    updated_at = now()
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.audit_logs (actor_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'preorder_settled',
    'order',
    v_order.id::text,
    jsonb_build_object('order_number', v_order.order_number, 'method', p_method, 'total_amount', v_order.total_amount)
  );

  RETURN jsonb_build_object('order', to_jsonb(v_order), 'payment', to_jsonb(v_existing_pay), 'replayed', false);
END;
$$;

REVOKE ALL ON FUNCTION public.settle_order(uuid, text, text, numeric, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.settle_order(uuid, text, text, numeric, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_preorder(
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
BEGIN
  IF NOT public.has_permission('preorders.manage') THEN
    RAISE EXCEPTION 'Anda tidak memiliki izin untuk membatalkan pre-order.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;
  IF v_order.fulfillment_type <> 'PREORDER' OR v_order.payment_status <> 'UNPAID' THEN
    RAISE EXCEPTION 'Hanya pre-order yang belum dibayar yang dapat dibatalkan langsung.';
  END IF;

  PERFORM set_config('app.void_in_progress', '1', true);

  UPDATE public.orders
  SET
    payment_status = 'VOID',
    voided_at = now(),
    voided_by = auth.uid(),
    void_reason = p_reason,
    void_note = NULLIF(trim(COALESCE(p_note, '')), ''),
    updated_at = now()
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.audit_logs (actor_id, action, target_type, target_id, details)
  VALUES (
    auth.uid(),
    'preorder_cancelled',
    'order',
    v_order.id::text,
    jsonb_build_object('order_number', v_order.order_number, 'reason', p_reason)
  );

  RETURN to_jsonb(v_order);
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_preorder(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_preorder(uuid, text, text) TO authenticated;
