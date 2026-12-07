-- Prompt 21: Pre-Order Schema, Immutability, View, Permissions & RPCs

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS fulfillment_type text NOT NULL DEFAULT 'LANGSUNG' CHECK (fulfillment_type IN ('LANGSUNG', 'PREORDER')),
  ADD COLUMN IF NOT EXISTS handover_type text NULL CHECK (handover_type IS NULL OR handover_type IN ('ANTAR', 'AMBIL')),
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS delivery_address text NULL CHECK (delivery_address IS NULL OR char_length(delivery_address) <= 300),
  ADD COLUMN IF NOT EXISTS delivery_map_url text NULL CHECK (delivery_map_url IS NULL OR delivery_map_url ~ '^https://(www\.)?(google\.com/maps|maps\.google\.com|maps\.app\.goo\.gl|goo\.gl/maps)'),
  ADD COLUMN IF NOT EXISTS delivery_note text NULL CHECK (delivery_note IS NULL OR char_length(delivery_note) <= 200),
  ADD COLUMN IF NOT EXISTS fulfillment_status text NOT NULL DEFAULT 'SELESAI' CHECK (fulfillment_status IN ('BARU', 'DIPRODUKSI', 'SIAP', 'DIKIRIM', 'SELESAI'));

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.orders'::regclass AND conname = 'orders_preorder_fields_check') THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_preorder_fields_check
      CHECK (fulfillment_type <> 'PREORDER' OR (customer_id IS NOT NULL AND handover_type IS NOT NULL AND scheduled_at IS NOT NULL));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.orders'::regclass AND conname = 'orders_antar_address_check') THEN
    ALTER TABLE public.orders ADD CONSTRAINT orders_antar_address_check
      CHECK (handover_type IS DISTINCT FROM 'ANTAR' OR (delivery_address IS NOT NULL AND char_length(trim(delivery_address)) > 0));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS orders_preorder_scheduled_idx
  ON public.orders (scheduled_at)
  WHERE fulfillment_type = 'PREORDER';

CREATE INDEX IF NOT EXISTS orders_fulfillment_status_scheduled_idx
  ON public.orders (fulfillment_status, scheduled_at);

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS item_type text NOT NULL DEFAULT 'PRODUCT' CHECK (item_type IN ('PRODUCT', 'DELIVERY_FEE'));

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS idempotency_key text NULL;

CREATE UNIQUE INDEX IF NOT EXISTS payments_idempotency_key_uniq
  ON public.payments (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS address text NULL;

GRANT INSERT (address), UPDATE (address) ON public.customers TO authenticated;

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS preorder_config jsonb NOT NULL DEFAULT '{"default_delivery_fee":0,"daily_capacity":0,"min_lead_hours":0}'::jsonb;

-- Extend immutability trigger for Pre-Order columns & fulfillment_status
CREATE OR REPLACE FUNCTION public.check_order_update_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_void_in_progress boolean := COALESCE(current_setting('app.void_in_progress', true), '') = '1';
  v_preorder_op boolean := COALESCE(current_setting('app.preorder_op', true), '') = '1';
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

  IF (
    NEW.fulfillment_type IS DISTINCT FROM OLD.fulfillment_type OR
    NEW.handover_type IS DISTINCT FROM OLD.handover_type OR
    NEW.scheduled_at IS DISTINCT FROM OLD.scheduled_at OR
    NEW.delivery_address IS DISTINCT FROM OLD.delivery_address OR
    NEW.delivery_map_url IS DISTINCT FROM OLD.delivery_map_url OR
    NEW.delivery_note IS DISTINCT FROM OLD.delivery_note OR
    NEW.fulfillment_status IS DISTINCT FROM OLD.fulfillment_status
  ) AND NOT v_preorder_op THEN
    RAISE EXCEPTION 'Akses Ditolak: Status dan jadwal pre-order hanya dapat diubah melalui prosedur resmi.';
  END IF;

  IF NOT v_preorder_op AND (
     NEW.id IS DISTINCT FROM OLD.id OR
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
     NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN
    RAISE EXCEPTION 'Akses Ditolak: Rincian transaksi dan data finansial bersifat permanen dan tidak dapat diubah.';
  END IF;

  RETURN NEW;
END;
$$;

-- Seed Pre-Order permissions
INSERT INTO public.role_permissions (role, permission, allowed)
VALUES
  ('manager', 'menu.preorders', true),
  ('cashier', 'menu.preorders', false),
  ('manager', 'pos.preorder', true),
  ('cashier', 'pos.preorder', true),
  ('manager', 'preorders.manage', true),
  ('cashier', 'preorders.manage', false)
ON CONFLICT (role, permission) DO NOTHING;

-- Update orders SELECT policy to include menu.preorders
DROP POLICY IF EXISTS orders_select_by_permission ON public.orders;
CREATE POLICY orders_select_by_permission
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (
    cashier_id = (SELECT auth.uid())
    OR public.has_permission('orders.view_all')
    OR public.has_permission('menu.preorders')
  );

-- Internal revenue-date view: PAID orders keyed by payment date (payments.paid_at)
CREATE OR REPLACE VIEW public.paid_orders_v
WITH (security_invoker = true) AS
SELECT
  o.*,
  COALESCE(MAX(p.paid_at), o.created_at) AS paid_at
FROM public.orders o
LEFT JOIN public.payments p ON p.order_id = o.id
WHERE o.payment_status = 'PAID'
GROUP BY o.id;

GRANT SELECT ON public.paid_orders_v TO authenticated;

-- Ignore DELIVERY_FEE lines in customer_top_products
CREATE OR REPLACE FUNCTION public.customer_top_products(
  p_customer_id uuid,
  p_limit int DEFAULT 3
)
RETURNS TABLE (
  product_id uuid,
  product_name text,
  total_quantity bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.has_permission('menu.customers') THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    oi.product_id,
    MAX(oi.product_name)::text AS product_name,
    SUM(oi.quantity)::bigint AS total_quantity
  FROM public.order_items oi
  INNER JOIN public.orders o ON o.id = oi.order_id
  WHERE o.customer_id = p_customer_id
    AND o.payment_status = 'PAID'
    AND oi.item_type = 'PRODUCT'
  GROUP BY oi.product_id
  ORDER BY SUM(oi.quantity) DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 3), 10));
END;
$$;
