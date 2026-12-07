-- ==============================================================================
-- Migration: 20261205000003_menu_permissions_and_orders_rls.sql
-- Purpose  : Menu + feature permission keys, dependency-enforcing save RPC,
--            and orders.view_all RLS on orders/order_items/payments.
-- ==============================================================================

-- 1. Migrate reports.view -> menu.reports preserving existing values
INSERT INTO public.role_permissions (role, permission, allowed)
SELECT role, 'menu.reports', allowed
FROM public.role_permissions
WHERE permission = 'reports.view'
ON CONFLICT (role, permission) DO UPDATE SET allowed = EXCLUDED.allowed;

DELETE FROM public.role_permissions WHERE permission = 'reports.view';

-- 2. Seed all 7 menu keys + 7 feature keys
INSERT INTO public.role_permissions (role, permission, allowed) VALUES
  -- Menus
  ('manager', 'menu.dashboard', true),
  ('cashier', 'menu.dashboard', false),
  ('manager', 'menu.pos', true),
  ('cashier', 'menu.pos', true),
  ('manager', 'menu.orders', true),
  ('cashier', 'menu.orders', true),
  ('manager', 'menu.customers', true),
  ('cashier', 'menu.customers', true),
  ('manager', 'menu.products', true),
  ('cashier', 'menu.products', false),
  ('manager', 'menu.reports', true),
  ('cashier', 'menu.reports', false),
  ('manager', 'menu.settings', true),
  ('cashier', 'menu.settings', false),
  -- Features
  ('manager', 'pos.discount', true),
  ('cashier', 'pos.discount', true),
  ('manager', 'orders.view_all', true),
  ('cashier', 'orders.view_all', false),
  ('manager', 'customers.manage', true),
  ('cashier', 'customers.manage', true),
  ('manager', 'customers.delete', true),
  ('cashier', 'customers.delete', false),
  ('manager', 'products.manage', true),
  ('cashier', 'products.manage', false),
  ('manager', 'reports.export', true),
  ('cashier', 'reports.export', false),
  ('manager', 'staff.view', true),
  ('cashier', 'staff.view', false)
ON CONFLICT (role, permission) DO NOTHING;

-- 3. Orders / order_items / payments SELECT RLS (own orders or orders.view_all)
DROP POLICY IF EXISTS "Authenticated users can view orders" ON public.orders;
CREATE POLICY "Authenticated users can view orders"
  ON public.orders FOR SELECT
  TO authenticated
  USING (cashier_id = auth.uid() OR public.has_permission('orders.view_all'));

DROP POLICY IF EXISTS "Authenticated users can view order items" ON public.order_items;
CREATE POLICY "Authenticated users can view order items"
  ON public.order_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (o.cashier_id = auth.uid() OR public.has_permission('orders.view_all'))
    )
  );

DROP POLICY IF EXISTS "Authenticated users can view payments" ON public.payments;
CREATE POLICY "Authenticated users can view payments"
  ON public.payments FOR SELECT
  TO authenticated
  USING (cashier_id = auth.uid() OR public.has_permission('orders.view_all'));

-- 4. Atomic owner-only RPC to save a role's permissions with dependency enforcement
CREATE OR REPLACE FUNCTION public.save_role_permissions(
  p_role TEXT,
  p_permissions JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_menu_dashboard BOOLEAN;
  v_menu_pos BOOLEAN := true; -- always locked on
  v_menu_orders BOOLEAN;
  v_menu_customers BOOLEAN;
  v_menu_products BOOLEAN;
  v_menu_reports BOOLEAN;
  v_menu_settings BOOLEAN;
  v_pos_discount BOOLEAN;
  v_orders_view_all BOOLEAN;
  v_customers_manage BOOLEAN;
  v_customers_delete BOOLEAN;
  v_products_manage BOOLEAN;
  v_reports_export BOOLEAN;
  v_staff_view BOOLEAN;
  v_final JSONB;
BEGIN
  IF public.current_user_role() IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Hanya pemilik toko yang dapat mengubah hak akses.' USING ERRCODE = '42501';
  END IF;

  IF p_role NOT IN ('manager', 'cashier') THEN
    RAISE EXCEPTION 'Peran "%" tidak dapat diubah.', p_role;
  END IF;

  v_menu_dashboard := COALESCE((p_permissions->>'menu.dashboard')::boolean, false);
  v_menu_orders := COALESCE((p_permissions->>'menu.orders')::boolean, false);
  v_menu_customers := COALESCE((p_permissions->>'menu.customers')::boolean, false);
  v_menu_products := COALESCE((p_permissions->>'menu.products')::boolean, false);
  v_menu_reports := COALESCE((p_permissions->>'menu.reports')::boolean, false);
  v_menu_settings := COALESCE((p_permissions->>'menu.settings')::boolean, false);

  -- Enforce dependency rule: features can only be on when their parent menu is on
  v_pos_discount := COALESCE((p_permissions->>'pos.discount')::boolean, false) AND v_menu_pos;
  v_orders_view_all := COALESCE((p_permissions->>'orders.view_all')::boolean, false) AND v_menu_orders;
  v_customers_manage := COALESCE((p_permissions->>'customers.manage')::boolean, false) AND v_menu_customers;
  v_customers_delete := COALESCE((p_permissions->>'customers.delete')::boolean, false) AND v_menu_customers;
  v_products_manage := COALESCE((p_permissions->>'products.manage')::boolean, false) AND v_menu_products;
  v_reports_export := COALESCE((p_permissions->>'reports.export')::boolean, false) AND v_menu_reports;
  v_staff_view := COALESCE((p_permissions->>'staff.view')::boolean, false) AND v_menu_settings;

  v_final := jsonb_build_object(
    'menu.dashboard', v_menu_dashboard,
    'menu.pos', v_menu_pos,
    'menu.orders', v_menu_orders,
    'menu.customers', v_menu_customers,
    'menu.products', v_menu_products,
    'menu.reports', v_menu_reports,
    'menu.settings', v_menu_settings,
    'pos.discount', v_pos_discount,
    'orders.view_all', v_orders_view_all,
    'customers.manage', v_customers_manage,
    'customers.delete', v_customers_delete,
    'products.manage', v_products_manage,
    'reports.export', v_reports_export,
    'staff.view', v_staff_view
  );

  INSERT INTO public.role_permissions (role, permission, allowed)
  SELECT p_role, key, (value)::boolean
  FROM jsonb_each_text(v_final)
  ON CONFLICT (role, permission) DO UPDATE SET allowed = EXCLUDED.allowed;

  PERFORM public.log_audit(
    'permissions.update',
    'role_permissions',
    p_role,
    jsonb_build_object('role', p_role, 'permissions', v_final)
  );

  RETURN v_final;
END;
$$;

REVOKE ALL ON FUNCTION public.save_role_permissions(TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_role_permissions(TEXT, JSONB) TO authenticated;
