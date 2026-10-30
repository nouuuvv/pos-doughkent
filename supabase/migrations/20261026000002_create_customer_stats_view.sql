-- ==============================================================================
-- PURI DONUTS OPERATIONS PORTAL - DATABASE MIGRATION SCRIPT (FASE 4C)
-- File: 20261026000002_create_customer_stats_view.sql
-- Description: View agregasi performa tinggi untuk statistik pelanggan setia:
--              1. Menghitung total_orders, total_spend, avg_order_value, dan last_order_date
--                 langsung di mesin PostgreSQL menggunakan agregasi database (GROUP BY).
--              2. Hanya menghitung pesanan dengan payment_status = 'PAID' dan customer_id valid.
--              3. Menghindari transfer data riwayat pesanan mentah (zero N+1 queries).
--              4. Dilengkapi index penunjang pada tabel orders(customer_id, payment_status).
-- Status: TERPISAH (Memerlukan persetujuan pengguna sebelum dijalankan di Supabase).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. INDEX OPTIMASI UNTUK AGREGASI PESANAN PELANGGAN
-- ------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_orders_customer_paid
    ON public.orders (customer_id, payment_status)
    WHERE customer_id IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. VIEW: CUSTOMER_ORDER_STATS (SECURITY INVOKER = TRUE)
-- ------------------------------------------------------------------------------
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
    COALESCE(COUNT(o.id) FILTER (WHERE o.payment_status = 'PAID'), 0)::BIGINT AS total_orders,
    COALESCE(SUM(o.total_amount) FILTER (WHERE o.payment_status = 'PAID'), 0)::NUMERIC(12, 2) AS total_spend,
    COALESCE(ROUND(AVG(o.total_amount) FILTER (WHERE o.payment_status = 'PAID'), 2), 0)::NUMERIC(12, 2) AS avg_order_value,
    MAX(o.created_at) FILTER (WHERE o.payment_status = 'PAID') AS last_order_date
FROM public.customers c
LEFT JOIN public.orders o ON o.customer_id = c.id
GROUP BY c.id;

COMMENT ON VIEW public.customer_order_stats IS 'View agregasi statistik kumulatif pelanggan terdaftar dari transaksi lunas (PAID)';

-- ------------------------------------------------------------------------------
-- 3. HAK AKSES EKSEKUSI / SELECT
-- ------------------------------------------------------------------------------
REVOKE ALL ON public.customer_order_stats FROM anon, PUBLIC;
GRANT SELECT ON public.customer_order_stats TO authenticated;
