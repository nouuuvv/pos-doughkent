-- ==============================================================================
-- PURI DONUTS - PENGUJIAN 1: FUNGSIONALITAS LOYALTY TIER (DENGAN ROLLBACK)
-- File: supabase/tests/01_functional_test.sql
-- Description: Menguji otomatisasi loyalty tier, progresi threshold belanja,
--              koreksi pembayaran, transaksi walk-in, dan backfill pelanggan lama.
--              Mematuhi seluruh constraint skema, foreign key, dan trigger proteksi finansial.
--              Diakhiri dengan ROLLBACK sehingga 100% aman tanpa residu data.
-- ==============================================================================

BEGIN;

DO $$
DECLARE
    -- Variabel Pelanggan Uji
    v_cust_flow UUID := gen_random_uuid();
    v_cust_bf1 UUID := gen_random_uuid();
    v_cust_bf2 UUID := gen_random_uuid();
    v_cust_bf3 UUID := gen_random_uuid();

    -- Variabel Transaksi Uji
    v_ord_flow1 UUID := gen_random_uuid();
    v_ord_flow2 UUID := gen_random_uuid();
    v_ord_flow3 UUID := gen_random_uuid();
    v_ord_walkin UUID := gen_random_uuid();

    -- Variabel Pemeriksaan
    v_tier_result TEXT;
BEGIN
    RAISE NOTICE '============================================================';
    RAISE NOTICE 'MEMULAI PENGUJIAN 1: FUNGSIONALITAS LOYALTY TIER';
    RAISE NOTICE '============================================================';

    -- --------------------------------------------------------------------------
    -- SKENARIO 1: INISIALISASI PELANGGAN BARU (OTOMATIS BRONZE)
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- SKENARIO 1: PELANGGAN BARU SELALU BRONZE ---';
    INSERT INTO public.customers (id, name, phone, email)
    VALUES (v_cust_flow, 'Pelanggan Uji Alur', '081299990001', 'alur@puridonuts.com');

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_flow;
    ASSERT v_tier_result = 'BRONZE', 'Gagal Skenario 1: Pelanggan baru harus BRONZE, didapat ' || COALESCE(v_tier_result, 'NULL');
    RAISE NOTICE '[PASS] Skenario 1: Pelanggan baru otomatis berstatus BRONZE.';

    -- --------------------------------------------------------------------------
    -- SKENARIO 2: PROGRESI TIER: BRONZE -> SILVER -> GOLD
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- SKENARIO 2: PROGRESI THRESHOLD BELANJA ---';

    -- Transaksi 1: Rp 450.000 (Total Rp 450.000 < Rp 500.000 -> Tetap BRONZE)
    -- Catatan: cashier_id diset NULL untuk memenuhi foreign key profiles
    INSERT INTO public.orders (
        id, order_number, idempotency_key, request_fingerprint,
        cashier_id, customer_id, customer_name, customer_phone,
        subtotal, discount_type, discount_value, discount_amount,
        tax_rate, tax_amount, total_amount, payment_status
    ) VALUES (
        v_ord_flow1, 'ORD-TEST-001', 'idemp-t01', 'fp-t01',
        NULL, v_cust_flow, 'Pelanggan Uji Alur', '081299990001',
        450000, 'PERCENT', 0, 0,
        0, 0, 450000, 'PAID'
    );

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_flow;
    ASSERT v_tier_result = 'BRONZE', 'Gagal Skenario 2a: Total 450k harus tetap BRONZE, didapat ' || COALESCE(v_tier_result, 'NULL');

    -- Transaksi 2: Rp 200.000 (Akumulasi Rp 650.000 >= Rp 500.000 -> Naik ke SILVER)
    INSERT INTO public.orders (
        id, order_number, idempotency_key, request_fingerprint,
        cashier_id, customer_id, customer_name, customer_phone,
        subtotal, discount_type, discount_value, discount_amount,
        tax_rate, tax_amount, total_amount, payment_status
    ) VALUES (
        v_ord_flow2, 'ORD-TEST-002', 'idemp-t02', 'fp-t02',
        NULL, v_cust_flow, 'Pelanggan Uji Alur', '081299990001',
        200000, 'PERCENT', 0, 0,
        0, 0, 200000, 'PAID'
    );

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_flow;
    ASSERT v_tier_result = 'SILVER', 'Gagal Skenario 2b: Total 650k harus naik ke SILVER, didapat ' || COALESCE(v_tier_result, 'NULL');

    -- Transaksi 3: Rp 1.400.000 (Akumulasi Rp 2.050.000 >= Rp 2.000.000 -> Naik ke GOLD)
    INSERT INTO public.orders (
        id, order_number, idempotency_key, request_fingerprint,
        cashier_id, customer_id, customer_name, customer_phone,
        subtotal, discount_type, discount_value, discount_amount,
        tax_rate, tax_amount, total_amount, payment_status
    ) VALUES (
        v_ord_flow3, 'ORD-TEST-003', 'idemp-t03', 'fp-t03',
        NULL, v_cust_flow, 'Pelanggan Uji Alur', '081299990001',
        1400000, 'PERCENT', 0, 0,
        0, 0, 1400000, 'PAID'
    );

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_flow;
    ASSERT v_tier_result = 'GOLD', 'Gagal Skenario 2c: Total 2.05jt harus naik ke GOLD, didapat ' || COALESCE(v_tier_result, 'NULL');

    RAISE NOTICE '[PASS] Skenario 2: Progresi BRONZE -> SILVER -> GOLD saat checkout berhasil.';

    -- --------------------------------------------------------------------------
    -- SKENARIO 3: KOREKSI STATUS PEMBAYARAN (PAID -> UNPAID)
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- SKENARIO 3: KOREKSI STATUS PEMBAYARAN ---';
    -- Mengubah payment_status diizinkan oleh trigger_protect_order_update
    -- Pembatalan Transaksi 3 (1.4jt) -> Total PAID sisa 650k -> Tier turun ke SILVER
    UPDATE public.orders
    SET payment_status = 'UNPAID'
    WHERE id = v_ord_flow3;

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_flow;
    ASSERT v_tier_result = 'SILVER', 'Gagal Skenario 3a: Total turun ke 650k harus turun ke SILVER, didapat ' || COALESCE(v_tier_result, 'NULL');

    -- Pembatalan Transaksi 2 (200k) -> Total PAID sisa 450k -> Tier turun ke BRONZE
    UPDATE public.orders
    SET payment_status = 'UNPAID'
    WHERE id = v_ord_flow2;

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_flow;
    ASSERT v_tier_result = 'BRONZE', 'Gagal Skenario 3b: Total turun ke 450k harus turun ke BRONZE, didapat ' || COALESCE(v_tier_result, 'NULL');

    RAISE NOTICE '[PASS] Skenario 3: Tier otomatis turun ketika payment_status diubah menjadi UNPAID.';

    -- --------------------------------------------------------------------------
    -- SKENARIO 4: TRANSAKSI WALK-IN (CUSTOMER_ID = NULL)
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- SKENARIO 4: TRANSAKSI WALK-IN ---';
    INSERT INTO public.orders (
        id, order_number, idempotency_key, request_fingerprint,
        cashier_id, customer_id, customer_name, customer_phone,
        subtotal, discount_type, discount_value, discount_amount,
        tax_rate, tax_amount, total_amount, payment_status
    ) VALUES (
        v_ord_walkin, 'ORD-TEST-WALKIN', 'idemp-walkin', 'fp-walkin',
        NULL, NULL, 'Pelanggan Umum', NULL,
        5000000, 'PERCENT', 0, 0,
        0, 0, 5000000, 'PAID'
    );

    -- Pastikan transaksi walk-in tidak mengubah tier pelanggan terdaftar
    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_flow;
    ASSERT v_tier_result = 'BRONZE', 'Gagal Skenario 4: Transaksi walk-in tidak boleh mempengaruhi pelanggan lain';
    RAISE NOTICE '[PASS] Skenario 4: Transaksi walk-in diproses tanpa efek samping.';

    -- --------------------------------------------------------------------------
    -- SKENARIO 5: BACKFILL PELANGGAN LAMA
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- SKENARIO 5: SINKRONISASI AWAL (BACKFILL) ---';
    INSERT INTO public.customers (id, name) VALUES
        (v_cust_bf1, 'Backfill Tanpa Order'),
        (v_cust_bf2, 'Backfill Silver Target'),
        (v_cust_bf3, 'Backfill Gold Target');

    -- Insert pesanan PAID historis untuk BF2 dan BF3
    INSERT INTO public.orders (
        id, order_number, idempotency_key, request_fingerprint,
        cashier_id, customer_id, customer_name,
        subtotal, discount_type, discount_value, discount_amount,
        tax_rate, tax_amount, total_amount, payment_status
    ) VALUES
        (gen_random_uuid(), 'ORD-BF-01', 'id-bf01', 'fp-bf01', NULL, v_cust_bf2, 'Cust BF2', 750000, 'PERCENT', 0, 0, 0, 0, 750000, 'PAID'),
        (gen_random_uuid(), 'ORD-BF-02', 'id-bf02', 'fp-bf02', NULL, v_cust_bf3, 'Cust BF3', 2500000, 'PERCENT', 0, 0, 0, 0, 2500000, 'PAID');

    -- Eksekusi logika backfill resmi
    UPDATE public.customers c
    SET loyalty_tier = public.calculate_customer_loyalty_tier(c.id),
        updated_at = now()
    WHERE id IN (v_cust_bf1, v_cust_bf2, v_cust_bf3)
      AND loyalty_tier IS DISTINCT FROM public.calculate_customer_loyalty_tier(c.id);

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_bf1;
    ASSERT v_tier_result = 'BRONZE', 'Gagal Skenario 5: BF1 harus BRONZE';

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_bf2;
    ASSERT v_tier_result = 'SILVER', 'Gagal Skenario 5: BF2 harus SILVER';

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_bf3;
    ASSERT v_tier_result = 'GOLD', 'Gagal Skenario 5: BF3 harus GOLD';

    RAISE NOTICE '[PASS] Skenario 5: Backfill menyinkronkan tier sesuai total transaksi historis.';

    RAISE NOTICE '============================================================';
    RAISE NOTICE 'SEMUA PENGUJIAN FUNGSIONAL BERHASIL 100%%!';
    RAISE NOTICE '============================================================';
END;
$$;

-- BATALKAN TRANSAKSI: Menjamin database 100% bersih tanpa residu
ROLLBACK;
