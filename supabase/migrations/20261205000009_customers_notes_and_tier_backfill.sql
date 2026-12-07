-- Prompt 16: Customers notes column + column-level grants + loyalty_tier backfill

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS notes text NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.customers'::regclass
      AND conname = 'customers_notes_max_length'
  ) THEN
    ALTER TABLE public.customers
      ADD CONSTRAINT customers_notes_max_length CHECK (notes IS NULL OR char_length(notes) <= 300);
  END IF;
END $$;

-- Grant column-level INSERT/UPDATE on notes to authenticated (loyalty_tier stays non-writable)
GRANT INSERT (notes), UPDATE (notes) ON public.customers TO authenticated;

-- One-time backfill for customers whose loyalty_tier drifted from calculate_customer_loyalty_tier
UPDATE public.customers
SET loyalty_tier = public.calculate_customer_loyalty_tier(id)
WHERE loyalty_tier IS DISTINCT FROM public.calculate_customer_loyalty_tier(id);
