-- Prompt 17: Global Customer Stats, View, Trigger & Top Products RPC

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS total_orders integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_spend numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_order_at timestamptz NULL;

CREATE INDEX IF NOT EXISTS customers_total_spend_desc_idx
  ON public.customers (total_spend DESC);

CREATE INDEX IF NOT EXISTS customers_last_order_at_desc_idx
  ON public.customers (last_order_at DESC NULLS LAST);

-- Extend trigger function: keep deterministic lock ordering, SECURITY DEFINER, search_path,
-- and recompute tier + total_orders + total_spend + last_order_at in ONE aggregate query.
CREATE OR REPLACE FUNCTION public.sync_customer_loyalty_tier_on_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cust_a uuid;
  v_cust_b uuid;
  v_first_lock uuid;
  v_second_lock uuid;
  v_target uuid;
  v_orders int;
  v_spend numeric(12,2);
  v_last timestamptz;
  v_tier text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_cust_a := OLD.customer_id;
    v_cust_b := NULL;
  ELSIF TG_OP = 'INSERT' THEN
    v_cust_a := NEW.customer_id;
    v_cust_b := NULL;
  ELSE
    v_cust_a := NEW.customer_id;
    IF OLD.customer_id IS DISTINCT FROM NEW.customer_id THEN
      v_cust_b := OLD.customer_id;
    ELSE
      v_cust_b := NULL;
    END IF;
  END IF;

  IF v_cust_a IS NULL AND v_cust_b IS NULL THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  -- Deterministic Lock Ordering to prevent deadlocks
  IF v_cust_a IS NOT NULL AND v_cust_b IS NOT NULL THEN
    v_first_lock := LEAST(v_cust_a, v_cust_b);
    v_second_lock := GREATEST(v_cust_a, v_cust_b);
  ELSIF v_cust_a IS NOT NULL THEN
    v_first_lock := v_cust_a;
    v_second_lock := NULL;
  ELSE
    v_first_lock := v_cust_b;
    v_second_lock := NULL;
  END IF;

  IF v_first_lock IS NOT NULL THEN
    PERFORM 1 FROM public.customers WHERE id = v_first_lock FOR UPDATE;
  END IF;
  IF v_second_lock IS NOT NULL THEN
    PERFORM 1 FROM public.customers WHERE id = v_second_lock FOR UPDATE;
  END IF;

  FOREACH v_target IN ARRAY ARRAY[v_cust_a, v_cust_b] LOOP
    IF v_target IS NOT NULL THEN
      SELECT
        COUNT(*)::int,
        COALESCE(SUM(total_amount), 0)::numeric(12,2),
        MAX(created_at)
      INTO v_orders, v_spend, v_last
      FROM public.orders
      WHERE customer_id = v_target
        AND payment_status = 'PAID';

      v_tier := CASE
        WHEN v_spend >= 2000000 THEN 'GOLD'
        WHEN v_spend >= 500000 THEN 'SILVER'
        ELSE 'BRONZE'
      END;

      UPDATE public.customers
      SET
        loyalty_tier = v_tier,
        total_orders = v_orders,
        total_spend = v_spend,
        last_order_at = v_last,
        updated_at = now()
      WHERE id = v_target;
    END IF;
  END LOOP;

  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$;

-- Backfill / repair function.
-- NOTE: TRUNCATE or session_replication_role = 'replica' bypass row triggers;
-- re-run recompute_all_customer_stats() after any such maintenance operation.
CREATE OR REPLACE FUNCTION public.recompute_all_customer_stats()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count int;
BEGIN
  WITH agg AS (
    SELECT
      c.id,
      COUNT(o.id)::int AS total_orders,
      COALESCE(SUM(o.total_amount), 0)::numeric(12,2) AS total_spend,
      MAX(o.created_at) AS last_order_at
    FROM public.customers c
    LEFT JOIN public.orders o
      ON o.customer_id = c.id
     AND o.payment_status = 'PAID'
    GROUP BY c.id
  )
  UPDATE public.customers c
  SET
    total_orders = agg.total_orders,
    total_spend = agg.total_spend,
    last_order_at = agg.last_order_at,
    loyalty_tier = CASE
      WHEN agg.total_spend >= 2000000 THEN 'GOLD'
      WHEN agg.total_spend >= 500000 THEN 'SILVER'
      ELSE 'BRONZE'
    END,
    updated_at = now()
  FROM agg
  WHERE c.id = agg.id;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.recompute_all_customer_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recompute_all_customer_stats() TO service_role;

-- Run one-time backfill
SELECT public.recompute_all_customer_stats();

-- View reading ONLY from customers (no join to orders, identical for all roles)
CREATE OR REPLACE VIEW public.customer_order_stats
WITH (security_invoker = true) AS
SELECT
  c.id AS customer_id,
  c.customer_code,
  c.name AS customer_name,
  c.phone AS customer_phone,
  c.email AS customer_email,
  c.loyalty_tier,
  c.created_at AS registered_at,
  c.total_orders,
  c.total_spend,
  CASE
    WHEN c.total_orders > 0 THEN ROUND(c.total_spend / c.total_orders, 2)
    ELSE 0::numeric
  END AS avg_order_value,
  c.last_order_at AS last_order_date,
  c.notes
FROM public.customers c;

GRANT SELECT ON public.customer_order_stats TO authenticated;

-- Global top products per customer (across all cashiers, no prices/order numbers/cashier ids)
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
  GROUP BY oi.product_id
  ORDER BY SUM(oi.quantity) DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 3), 10));
END;
$$;

REVOKE ALL ON FUNCTION public.customer_top_products(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_top_products(uuid, int) TO authenticated;
