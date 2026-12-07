-- ==============================================================================
-- Migration: 20261205000005_store_auto_lock_minutes.sql
-- Purpose  : Add auto_lock_minutes (0, 2, 5, 10, 15) to store_settings.
-- ==============================================================================

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS auto_lock_minutes INT NOT NULL DEFAULT 10
  CHECK (auto_lock_minutes IN (0, 2, 5, 10, 15));
