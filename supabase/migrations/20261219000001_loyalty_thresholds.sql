-- Configurable customer loyalty tier thresholds on store_settings.
-- Tiers remain trigger-computed in Postgres; cashiers cannot write customers.loyalty_tier.

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS loyalty_silver_min numeric(12,2) NOT NULL DEFAULT 500000,
  ADD COLUMN IF NOT EXISTS loyalty_gold_min numeric(12,2) NOT NULL DEFAULT 2000000;

ALTER TABLE public.store_settings
  DROP CONSTRAINT IF EXISTS store_settings_loyalty_thresholds_check;

ALTER TABLE public.store_settings
  ADD CONSTRAINT store_settings_loyalty_thresholds_check
  CHECK (loyalty_silver_min > 0 AND loyalty_gold_min > loyalty_silver_min);

CREATE OR REPLACE FUNCTION public.loyalty_tier_for_spend(p_spend numeric)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_silver numeric(12,2);
  v_gold numeric(12,2);
BEGIN
  SELECT loyalty_silver_min, loyalty_gold_min
  INTO v_silver, v_gold
  FROM public.store_settings
  LIMIT 1;

  v_silver := COALESCE(v_silver, 500000);
  v_gold := COALESCE(v_gold, 2000000);

  IF COALESCE(p_spend, 0) >= v_gold THEN
    RETURN 'GOLD';
  ELSIF COALESCE(p_spend, 0) >= v_silver THEN
    RETURN 'SILVER';
  ELSE
    RETURN 'BRONZE';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.loyalty_tier_for_spend(numeric) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.calculate_customer_loyalty_tier(p_customer_id UUID)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_total_spend numeric(12,2);
BEGIN
  SELECT COALESCE(SUM(total_amount), 0)::numeric(12,2)
  INTO v_total_spend
  FROM public.orders
  WHERE customer_id = p_customer_id
    AND payment_status = 'PAID';

  RETURN public.loyalty_tier_for_spend(v_total_spend);
END;
$$;

REVOKE ALL ON FUNCTION public.calculate_customer_loyalty_tier(UUID) FROM PUBLIC, anon, authenticated;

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

      v_tier := public.loyalty_tier_for_spend(v_spend);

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
    loyalty_tier = public.loyalty_tier_for_spend(agg.total_spend),
    updated_at = now()
  FROM agg
  WHERE c.id = agg.id;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.recompute_all_customer_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recompute_all_customer_stats() TO service_role;

CREATE OR REPLACE FUNCTION public.trg_recompute_loyalty_on_threshold_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.recompute_all_customer_stats();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_recompute_loyalty_on_threshold_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS store_settings_loyalty_thresholds_recompute ON public.store_settings;

CREATE TRIGGER store_settings_loyalty_thresholds_recompute
  AFTER UPDATE OF loyalty_silver_min, loyalty_gold_min ON public.store_settings
  FOR EACH ROW
  WHEN (
    OLD.loyalty_silver_min IS DISTINCT FROM NEW.loyalty_silver_min
    OR OLD.loyalty_gold_min IS DISTINCT FROM NEW.loyalty_gold_min
  )
  EXECUTE FUNCTION public.trg_recompute_loyalty_on_threshold_change();
