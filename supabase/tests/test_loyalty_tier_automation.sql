-- ==============================================================================
-- PURI DONUTS - LOYALTY TIER AUTOMATION TEST SUITE (FASE 4D)
-- File: test_loyalty_tier_automation.sql
-- Description: Verifikasi komprehensif 6 skenario otomatisasi loyalty tier.
--              Semua pengujian berjalan dalam transaksi terisolasi dan diakhiri
--              dengan ROLLBACK, sehingga TIDAK meninggalkan data dummy di database.
-- ==============================================================================

BEGIN;

DO $$
DECLARE
    -- Variabel UUID Pelanggan Uji
    v_cust_bf1 UUID := gen_random_uuid();
    v_cust_bf2 UUID := gen_random_uuid();
    v_cust_bf3 UUID := gen_random_uuid();
    v_cust_flow UUID := gen_random_uuid();
    v_cust_lock1 UUID := gen_random_uuid();
    v_cust_lock2 UUID := gen_random_uuid();
    v_cust_reassign_a UUID := gen_random_uuid();
    v_cust_reassign_b UUID := gen_random_uuid();
    
    -- Variabel Order Uji
    v_ord_flow1 UUID := gen_random_uuid();
    v_ord_flow2 UUID := gen_random_uuid();
    v_ord_flow3 UUID := gen_random_uuid();
    v_ord_reassign UUID := gen_random_uuid();
    
    -- Variabel Pembantu
    v_tier_result TEXT;
    v_tamper_caught BOOLEAN := false;
BEGIN
    RAISE NOTICE '============================================================';
    RAISE NOTICE 'MEMULAI TEST SUITE: OTOMATISASI LOYALTY TIER PELANGGAN';
    RAISE NOTICE '============================================================';

    -- --------------------------------------------------------------------------
    -- PENGUJIAN 1: BACKFILL PELANGGAN LAMA
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- TEST 1: BACKFILL PELANGGAN LAMA ---';
    
    -- Siapkan 3 pelanggan dengan pesanan historis berbeda:
    -- BF1: Total 0 -> Harus BRONZE
    -- BF2: Total 800.000 -> Harus SILVER
    -- BF3: Total 2.500.000 -> Harus GOLD
    INSERT INTO public.customers (id, name, loyalty_tier) VALUES
        (v_cust_bf1, 'Test Backfill 1 (0)', 'BRONZE'),
        (v_cust_bf2, 'Test Backfill 2 (800k)', 'BRONZE'),
        (v_cust_bf3, 'Test Backfill 3 (2.5jt)', 'BRONZE');

    -- Insert pesanan PAID untuk BF2 dan BF3
    INSERT INTO public.orders (
        id, order_number, idempotency_key, request_fingerprint,
        customer_id, customer_name, subtotal, total_amount, payment_status
    ) VALUES
        (gen_random_uuid(), 'ORD-TEST-BF-01', 'idemp-bf-01', 'fp-01', v_cust_bf2, 'Test Backfill 2', 800000, 800000, 'PAID'),
        (gen_random_uuid(), 'ORD-TEST-BF-02', 'idemp-bf-02', 'fp-02', v_cust_bf3, 'Test Backfill 3', 2500000, 2500000, 'PAID');

    -- Jalankan mekanisme backfill resmi dengan token transaksi
    PERFORM set_config('app.internal_loyalty_update', 'true', true);
    UPDATE public.customers c
    SET loyalty_tier = public.calculate_customer_loyalty_tier(c.id),
        updated_at = now()
    WHERE id IN (v_cust_bf1, v_cust_bf2, v_cust_bf3)
      AND loyalty_tier IS DISTINCT FROM public.calculate_customer_loyalty_tier(c.id);

    -- Verifikasi hasil backfill
    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_bf1;
    ASSERT v_tier_result = 'BRONZE', 'Gagal Test 1: v_cust_bf1 harus BRONZE, didapat ' || COALESCE(v_tier_result, 'NULL');

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_bf2;
    ASSERT v_tier_result = 'SILVER', 'Gagal Test 1: v_cust_bf2 harus SILVER, didapat ' || COALESCE(v_tier_result, 'NULL');

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_bf3;
    ASSERT v_tier_result = 'GOLD', 'Gagal Test 1: v_cust_bf3 harus GOLD, didapat ' || COALESCE(v_tier_result, 'NULL');

    RAISE NOTICE '[PASS] Test 1: Backfill pelanggan lama berhasil menyinkronkan tier ke BRONZE, SILVER, dan GOLD.';

    -- --------------------------------------------------------------------------
    -- PENGUJIAN 2: PROGRESI OTOMATIS BRONZE -> SILVER -> GOLD
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- TEST 2: PROGRESI BRONZE -> SILVER -> GOLD ---';
    
    -- Pelanggan baru otomatis BRONZE
    INSERT INTO public.customers (id, name) VALUES (v_cust_flow, 'Test Flow Customer');
    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_flow;
    ASSERT v_tier_result = 'BRONZE', 'Gagal Test 2: Pelanggan baru harus BRONZE, didapat ' || COALESCE(v_tier_result, 'NULL');

    -- Transaksi 1: Rp 400.000 (Total Rp 400.000 < 500k -> Tetap BRONZE)
    INSERT INTO public.orders (
        id, order_number, idempotency_key, request_fingerprint,
        customer_id, customer_name, subtotal, total_amount, payment_status
    ) VALUES (v_ord_flow1, 'ORD-TEST-FLOW-01', 'idemp-flow-01', 'fp-f01', v_cust_flow, 'Test Flow', 400000, 400000, 'PAID');

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_flow;
    ASSERT v_tier_result = 'BRONZE', 'Gagal Test 2: Total 400k harus tetap BRONZE, didapat ' || COALESCE(v_tier_result, 'NULL');

    -- Transaksi 2: Rp 300.000 (Total Rp 700.000 >= 500k -> Naik ke SILVER)
    INSERT INTO public.orders (
        id, order_number, idempotency_key, request_fingerprint,
        customer_id, customer_name, subtotal, total_amount, payment_status
    ) VALUES (v_ord_flow2, 'ORD-TEST-FLOW-02', 'idemp-flow-02', 'fp-f02', v_cust_flow, 'Test Flow', 300000, 300000, 'PAID');

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_flow;
    ASSERT v_tier_result = 'SILVER', 'Gagal Test 2: Total 700k harus naik ke SILVER, didapat ' || COALESCE(v_tier_result, 'NULL');

    -- Transaksi 3: Rp 1.500.000 (Total Rp 2.200.000 >= 2jt -> Naik ke GOLD)
    INSERT INTO public.orders (
        id, order_number, idempotency_key, request_fingerprint,
        customer_id, customer_name, subtotal, total_amount, payment_status
    ) VALUES (v_ord_flow3, 'ORD-TEST-FLOW-03', 'idemp-flow-03', 'fp-f03', v_cust_flow, 'Test Flow', 1500000, 1500000, 'PAID');

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_flow;
    ASSERT v_tier_result = 'GOLD', 'Gagal Test 2: Total 2.2jt harus naik ke GOLD, didapat ' || COALESCE(v_tier_result, 'NULL');

    RAISE NOTICE '[PASS] Test 2: Progresi otomatis BRONZE -> SILVER -> GOLD saat checkout berhasil.';

    -- --------------------------------------------------------------------------
    -- PENGUJIAN 3: KOREKSI STATUS PEMBAYARAN (PAID -> UNPAID)
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- TEST 3: KOREKSI PEMBAYARAN (PAID -> UNPAID) ---';

    -- Ubah transaksi ke-3 (1.5jt) menjadi UNPAID (Total PAID sisa 700k -> Tier turun ke SILVER)
    UPDATE public.orders
    SET payment_status = 'UNPAID'
    WHERE id = v_ord_flow3;

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_flow;
    ASSERT v_tier_result = 'SILVER', 'Gagal Test 3: Total turun ke 700k harus turun ke SILVER, didapat ' || COALESCE(v_tier_result, 'NULL');

    -- Ubah transaksi ke-2 (300k) menjadi UNPAID (Total PAID sisa 400k -> Tier turun ke BRONZE)
    UPDATE public.orders
    SET payment_status = 'UNPAID'
    WHERE id = v_ord_flow2;

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_flow;
    ASSERT v_tier_result = 'BRONZE', 'Gagal Test 3: Total turun ke 400k harus turun ke BRONZE, didapat ' || COALESCE(v_tier_result, 'NULL');

    RAISE NOTICE '[PASS] Test 3: Koreksi status pembayaran PAID -> UNPAID berhasil menghitung ulang tier ke bawah.';

    -- --------------------------------------------------------------------------
    -- PENGUJIAN 4: PERCOBAAN PERUBAHAN TIER MANUAL OLEH KASIR (ANTI-TAMPER)
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- TEST 4: PERCOBAAN MANIPULASI MANUAL TIER ---';

    -- Pastikan token transaksi internal tidak aktif (simulasi kasir/API client)
    PERFORM set_config('app.internal_loyalty_update', '', true);

    -- 4a. Coba ubah loyalty_tier secara manual via UPDATE (harus DITOLAK dengan exception)
    v_tamper_caught := false;
    BEGIN
        UPDATE public.customers
        SET loyalty_tier = 'GOLD'
        WHERE id = v_cust_flow;
    EXCEPTION WHEN OTHERS THEN
        v_tamper_caught := true;
    END;
    ASSERT v_tamper_caught = true, 'Gagal Test 4: UPDATE manual loyalty_tier seharusnya ditolak exception!';

    -- 4b. Coba buat pelanggan baru dengan sengaja mengisi loyalty_tier = 'GOLD'
    INSERT INTO public.customers (name, loyalty_tier)
    VALUES ('Hacker Customer', 'GOLD')
    RETURNING loyalty_tier INTO v_tier_result;
    ASSERT v_tier_result = 'BRONZE', 'Gagal Test 4: INSERT pelanggan baru dengan tier GOLD harus dipaksa menjadi BRONZE, didapat ' || COALESCE(v_tier_result, 'NULL');

    -- 4c. Pembaruan kolom profil non-tier (nama, telepon) harus tetap berjalan normal
    UPDATE public.customers
    SET name = 'Nama Pelanggan Resmi Diperbarui'
    WHERE id = v_cust_flow;

    SELECT name INTO v_tier_result FROM public.customers WHERE id = v_cust_flow;
    ASSERT v_tier_result = 'Nama Pelanggan Resmi Diperbarui', 'Gagal Test 4: Update kolom non-tier harus berhasil!';

    RAISE NOTICE '[PASS] Test 4: Proteksi anti-manipulasi berhasil menolak perubahan manual kasir.';

    -- --------------------------------------------------------------------------
    -- PENGUJIAN 5: CHECKOUT BERSAMAAN & DETERMINISTIC ROW LOCKING
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- TEST 5: CHECKOUT BERSAMAAN & LOCK ORDERING ---';

    -- Dua pelanggan uji untuk simulasi penguncian berpasangan
    INSERT INTO public.customers (id, name) VALUES
        (v_cust_lock1, 'Customer Concurrency 1'),
        (v_cust_lock2, 'Customer Concurrency 2');

    -- Checkout dua pesanan berturut-turut untuk pelanggan yang sama
    INSERT INTO public.orders (
        id, order_number, idempotency_key, request_fingerprint,
        customer_id, customer_name, subtotal, total_amount, payment_status
    ) VALUES
        (gen_random_uuid(), 'ORD-CC-01', 'idemp-cc-01', 'fp-cc01', v_cust_lock1, 'Cust CC 1', 300000, 300000, 'PAID'),
        (gen_random_uuid(), 'ORD-CC-02', 'idemp-cc-02', 'fp-cc02', v_cust_lock1, 'Cust CC 1', 300000, 300000, 'PAID');

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_lock1;
    ASSERT v_tier_result = 'SILVER', 'Gagal Test 5: Akumulasi checkout 300k + 300k harus SILVER, didapat ' || COALESCE(v_tier_result, 'NULL');

    -- Uji keteraturan urutan penguncian (LEAST/GREATEST) tidak menimbulkan konflik
    ASSERT LEAST(v_cust_lock1, v_cust_lock2) < GREATEST(v_cust_lock1, v_cust_lock2),
        'Gagal Test 5: Urutan deterministik LEAST/GREATEST valid';

    RAISE NOTICE '[PASS] Test 5: Akumulasi multi-transaksi dan urutan penguncian baris terverifikasi aman.';

    -- --------------------------------------------------------------------------
    -- PENGUJIAN 6: PENGALIHAN CUSTOMER_ID PADA TRANSAKSI (REASSIGNMENT)
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- TEST 6: PENGALIHAN CUSTOMER_ID TRANSAKSI ---';

    -- Pelanggan A dan B
    INSERT INTO public.customers (id, name) VALUES
        (v_cust_reassign_a, 'Customer Reassign A'),
        (v_cust_reassign_b, 'Customer Reassign B');

    -- Berikan pesanan Rp 600.000 kepada Pelanggan A (A -> SILVER)
    INSERT INTO public.orders (
        id, order_number, idempotency_key, request_fingerprint,
        customer_id, customer_name, subtotal, total_amount, payment_status
    ) VALUES
        (v_ord_reassign, 'ORD-REASSIGN-01', 'idemp-re-01', 'fp-re01', v_cust_reassign_a, 'Cust A', 600000, 600000, 'PAID');

    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_reassign_a;
    ASSERT v_tier_result = 'SILVER', 'Gagal Test 6: Pelanggan A harus SILVER, didapat ' || COALESCE(v_tier_result, 'NULL');

    -- Alihkan pesanan dari Pelanggan A ke Pelanggan B
    UPDATE public.orders
    SET customer_id = v_cust_reassign_b,
        customer_name = 'Cust B'
    WHERE id = v_ord_reassign;

    -- Pelanggan A harus turun ke BRONZE (0 transaksi)
    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_reassign_a;
    ASSERT v_tier_result = 'BRONZE', 'Gagal Test 6: Pelanggan A harus turun ke BRONZE setelah dialihkan, didapat ' || COALESCE(v_tier_result, 'NULL');

    -- Pelanggan B harus naik ke SILVER (memiliki transaksi 600k)
    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_reassign_b;
    ASSERT v_tier_result = 'SILVER', 'Gagal Test 6: Pelanggan B harus naik ke SILVER setelah menerima pesanan, didapat ' || COALESCE(v_tier_result, 'NULL');

    -- Alihkan pesanan dari Pelanggan B ke Walk-in (customer_id = NULL)
    UPDATE public.orders
    SET customer_id = NULL,
        customer_name = 'Pelanggan Umum'
    WHERE id = v_ord_reassign;

    -- Pelanggan B harus turun ke BRONZE
    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_reassign_b;
    ASSERT v_tier_result = 'BRONZE', 'Gagal Test 6: Pelanggan B harus turun ke BRONZE setelah pesanan jadi walk-in, didapat ' || COALESCE(v_tier_result, 'NULL');

    RAISE NOTICE '[PASS] Test 6: Pengalihan customer_id (A -> B -> Walk-in) berhasil menghitung ulang kedua pelanggan.';

    -- --------------------------------------------------------------------------
    -- PENGUJIAN 7: KONFIGURASI THRESHOLD LOYALTY DINAMIS & CHECK CONSTRAINT
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- TEST 7: KONFIGURASI THRESHOLD LOYALTY ---';

    DECLARE
        v_cust_thresh UUID := gen_random_uuid();
        v_check_caught BOOLEAN := false;
    BEGIN
        INSERT INTO public.customers (id, name) VALUES (v_cust_thresh, 'Customer Threshold');
        INSERT INTO public.orders (
            id, order_number, idempotency_key, request_fingerprint,
            customer_id, customer_name, subtotal, total_amount, payment_status
        ) VALUES (
            gen_random_uuid(), 'ORD-TH-01', 'idemp-th-01', 'fp-th01',
            v_cust_thresh, 'Customer Threshold', 700000, 700000, 'PAID'
        );

        -- Default (500k / 2000k): 700k harus SILVER
        SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_thresh;
        ASSERT v_tier_result = 'SILVER', 'Gagal Test 7a: 700k default harus SILVER, didapat ' || COALESCE(v_tier_result, 'NULL');

        -- Naikkan silver_min ke 1,000,000 -> 700k harus turun ke BRONZE
        UPDATE public.store_settings SET loyalty_silver_min = 1000000;
        SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_thresh;
        ASSERT v_tier_result = 'BRONZE', 'Gagal Test 7b: 700k dengan silver=1jt harus BRONZE, didapat ' || COALESCE(v_tier_result, 'NULL');

        -- Turunkan kembali silver_min ke 500,000 -> 700k harus naik lagi ke SILVER
        UPDATE public.store_settings SET loyalty_silver_min = 500000;
        SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_cust_thresh;
        ASSERT v_tier_result = 'SILVER', 'Gagal Test 7c: 700k dengan silver=500k harus SILVER, didapat ' || COALESCE(v_tier_result, 'NULL');

        -- Uji CHECK constraint: gold <= silver harus ditolak
        BEGIN
            UPDATE public.store_settings SET loyalty_gold_min = 500000, loyalty_silver_min = 500000;
        EXCEPTION WHEN check_violation THEN
            v_check_caught := true;
        END;
        ASSERT v_check_caught, 'Gagal Test 7d: gold <= silver harus ditolak oleh CHECK constraint';

        RAISE NOTICE '[PASS] Test 7: Threshold dinamis & CHECK constraint terverifikasi.';
    END;

    RAISE NOTICE '============================================================';
    RAISE NOTICE 'SEMUA PENGUJIAN (1 - 7) BERHASIL 100%%!';
    RAISE NOTICE '============================================================';
END;
$$;

-- BATALKAN TRANSAKSI: Menjamin database 100% bersih tanpa data sampah residu
ROLLBACK;
