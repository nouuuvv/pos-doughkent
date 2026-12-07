-- ==============================================================================
-- Test: 04_settings_foundation_test.sql
-- Verifies:
--   1. Cashier cannot update role_permissions
--   2. Cashier cannot insert a product by default, and CAN after owner flips
--      products.manage = true for cashier
--   3. Deactivated user gets NULL from current_user_role()
-- Runs inside a transaction and rolls back all test mutations.
-- ==============================================================================

BEGIN;

DO $$
DECLARE
  v_owner_id UUID;
  v_cashier_id UUID := gen_random_uuid();
  v_updated INT;
  v_role TEXT;
BEGIN
  SELECT id INTO v_owner_id FROM public.profiles WHERE role = 'owner' AND is_active = true LIMIT 1;
  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'No active owner profile found for test';
  END IF;

  INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, aud, role)
  VALUES (v_cashier_id, 'test_cashier_04@local.test', 'x', now(), now(), now(), '{}'::jsonb, '{"full_name":"Test Cashier"}'::jsonb, 'authenticated', 'authenticated');

  -- 1. Cashier cannot update role_permissions
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_cashier_id, 'role', 'authenticated')::text, true);

  UPDATE public.role_permissions SET allowed = true WHERE role = 'cashier' AND permission = 'products.manage';
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> 0 THEN
    RAISE EXCEPTION 'FAIL: cashier was able to update role_permissions';
  END IF;

  -- 2a. Cashier cannot insert a product by default
  BEGIN
    INSERT INTO public.products (name, category, price, sku, is_available)
    VALUES ('Test Donut Blocked', 'Classic', 10000, 'TEST-BLK-01', true);
    RAISE EXCEPTION 'FAIL: cashier was able to insert product without products.manage';
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL; -- expected
  END;

  -- 2b. Owner flips products.manage = true for cashier
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id, 'role', 'authenticated')::text, true);
  UPDATE public.role_permissions SET allowed = true WHERE role = 'cashier' AND permission = 'products.manage';
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> 1 THEN
    RAISE EXCEPTION 'FAIL: owner could not update role_permissions';
  END IF;

  -- 2c. Cashier CAN now insert a product
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_cashier_id, 'role', 'authenticated')::text, true);
  INSERT INTO public.products (name, category, price, sku, is_available)
  VALUES ('Test Donut Allowed', 'Classic', 10000, 'TEST-OK-01', true);

  -- 3. Deactivated user gets NULL from current_user_role()
  PERFORM set_config('role', 'postgres', true);
  UPDATE public.profiles SET is_active = false WHERE id = v_cashier_id;

  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_cashier_id, 'role', 'authenticated')::text, true);
  SELECT public.current_user_role() INTO v_role;
  IF v_role IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: deactivated user got role % instead of NULL', v_role;
  END IF;

  RAISE NOTICE 'PASS: All 04_settings_foundation_test assertions passed.';
END $$;

ROLLBACK;
