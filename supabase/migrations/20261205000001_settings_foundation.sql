-- ==============================================================================
-- Migration: 20261205000001_settings_foundation.sql
-- Purpose  : Staff activation/username, role_permissions + has_permission(),
--            audit_logs + log_audit(), product-images bucket, and
--            store_settings.payment_config.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PROFILES: is_active, username, phone
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS username TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'profiles_username_format_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_username_format_check
      CHECK (username IS NULL OR username ~ '^[a-z0-9._]{3,20}$');
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_unique_idx
  ON public.profiles (username)
  WHERE username IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. UPDATE current_user_role() — return NULL when profile is inactive
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT role
  FROM public.profiles
  WHERE id = auth.uid()
    AND is_active = true;
$$;

REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. ROLE PERMISSIONS TABLE & DEFAULTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.role_permissions (
  role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'cashier')),
  permission TEXT NOT NULL,
  allowed BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (role, permission)
);

INSERT INTO public.role_permissions (role, permission, allowed) VALUES
  ('manager', 'pos.discount', true),
  ('cashier', 'pos.discount', true),
  ('manager', 'reports.view', true),
  ('cashier', 'reports.view', false),
  ('manager', 'products.manage', true),
  ('cashier', 'products.manage', false),
  ('manager', 'customers.manage', true),
  ('cashier', 'customers.manage', true),
  ('manager', 'customers.delete', true),
  ('cashier', 'customers.delete', false),
  ('manager', 'staff.view', true),
  ('cashier', 'staff.view', false)
ON CONFLICT (role, permission) DO NOTHING;

ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.role_permissions FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON TABLE public.role_permissions TO authenticated;

DROP POLICY IF EXISTS "Authenticated users can view role permissions" ON public.role_permissions;
CREATE POLICY "Authenticated users can view role permissions"
  ON public.role_permissions FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Owners can update non-owner role permissions" ON public.role_permissions;
CREATE POLICY "Owners can update non-owner role permissions"
  ON public.role_permissions FOR UPDATE
  TO authenticated
  USING (public.current_user_role() = 'owner' AND role <> 'owner')
  WITH CHECK (public.current_user_role() = 'owner' AND role <> 'owner');

-- ------------------------------------------------------------------------------
-- 4. public.has_permission(p text)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_permission(p TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN public.current_user_role() IS NULL THEN false
    WHEN public.current_user_role() = 'owner' THEN true
    ELSE COALESCE(
      (
        SELECT rp.allowed
        FROM public.role_permissions rp
        WHERE rp.role = public.current_user_role()
          AND rp.permission = p
      ),
      false
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.has_permission(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_permission(TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 5. REWRITE EXISTING RLS POLICIES TO USE has_permission()
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Managers and owners can insert products" ON public.products;
CREATE POLICY "Managers and owners can insert products"
  ON public.products FOR INSERT
  TO authenticated
  WITH CHECK (public.has_permission('products.manage'));

DROP POLICY IF EXISTS "Managers and owners can update products" ON public.products;
CREATE POLICY "Managers and owners can update products"
  ON public.products FOR UPDATE
  TO authenticated
  USING (public.has_permission('products.manage'))
  WITH CHECK (public.has_permission('products.manage'));

DROP POLICY IF EXISTS "Managers and owners can delete customers" ON public.customers;
CREATE POLICY "Managers and owners can delete customers"
  ON public.customers FOR DELETE
  TO authenticated
  USING (public.has_permission('customers.delete'));

DROP POLICY IF EXISTS "Authenticated users can view profiles" ON public.profiles;
CREATE POLICY "Authenticated users can view profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.has_permission('staff.view'));

-- ------------------------------------------------------------------------------
-- 6. AUDIT LOGS TABLE & public.log_audit()
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_name TEXT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx
  ON public.audit_logs (created_at DESC);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.audit_logs TO authenticated;

DROP POLICY IF EXISTS "Owners can view audit logs" ON public.audit_logs;
CREATE POLICY "Owners can view audit logs"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.current_user_role() = 'owner');

CREATE OR REPLACE FUNCTION public.log_audit(
  p_action TEXT,
  p_target_type TEXT,
  p_target_id TEXT DEFAULT NULL,
  p_details JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_actor_name TEXT;
  v_log_id UUID;
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: auth.uid() is required';
  END IF;

  SELECT full_name INTO v_actor_name
  FROM public.profiles
  WHERE id = v_actor_id;

  INSERT INTO public.audit_logs (actor_id, actor_name, action, target_type, target_id, details)
  VALUES (v_actor_id, v_actor_name, p_action, p_target_type, p_target_id, COALESCE(p_details, '{}'::jsonb))
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

REVOKE ALL ON FUNCTION public.log_audit(TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_audit(TEXT, TEXT, TEXT, JSONB) TO authenticated;

-- ------------------------------------------------------------------------------
-- 7. STORAGE BUCKET: product-images (public read, 2MB, png/jpeg/webp)
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  true,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public can view product images" ON storage.objects;
CREATE POLICY "Public can view product images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Authorized users can upload product images" ON storage.objects;
CREATE POLICY "Authorized users can upload product images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'product-images'
    AND public.has_permission('products.manage')
  );

DROP POLICY IF EXISTS "Authorized users can update product images" ON storage.objects;
CREATE POLICY "Authorized users can update product images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND public.has_permission('products.manage')
  )
  WITH CHECK (
    bucket_id = 'product-images'
    AND public.has_permission('products.manage')
  );

DROP POLICY IF EXISTS "Authorized users can delete product images" ON storage.objects;
CREATE POLICY "Authorized users can delete product images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND public.has_permission('products.manage')
  );

-- ------------------------------------------------------------------------------
-- 8. STORE SETTINGS: payment_config jsonb
-- ------------------------------------------------------------------------------
ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS payment_config JSONB NOT NULL DEFAULT
    '{"methods":{"TUNAI":{"enabled":true},"QRIS":{"enabled":true,"qris_image_url":null,"merchant_name":null},"TRANSFER":{"enabled":true,"accounts":[]},"LAINNYA":{"enabled":true}}}'::jsonb;
