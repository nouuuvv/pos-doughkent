-- Prevent duplicate product names (case- and outer-whitespace-insensitive).
-- Aborts with a clear message if existing duplicates are found.

DO $$
DECLARE
  v_dups text;
BEGIN
  SELECT string_agg(norm || ' (' || cnt || ')', ', ')
  INTO v_dups
  FROM (
    SELECT lower(btrim(name)) AS norm, count(*) AS cnt
    FROM public.products
    GROUP BY lower(btrim(name))
    HAVING count(*) > 1
  ) d;

  IF v_dups IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot create products_name_unique: duplicate product names exist: %', v_dups;
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS products_name_unique
  ON public.products (lower(btrim(name)));
