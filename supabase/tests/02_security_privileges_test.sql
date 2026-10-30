-- ==============================================================================
-- PURI DONUTS - PENGUJIAN 2: HAK AKSES DATABASE & ROLE AUTHENTICATED / KASIR
-- File: supabase/tests/02_security_privileges_test.sql
-- Description: Menguji pembatasan hak akses level kolom native PostgreSQL:
--              1. Memastikan role 'authenticated' (kasir) DITOLAK saat mencoba
--                 mengubah atau mengisi kolom `loyalty_tier` (Error 42501).
--              2. Memastikan role 'authenticated' TETAP DAPAT melakukan INSERT dan
--                 UPDATE data profil biasa (nama, telepon, email).
--              3. Memastikan fungsi internal calculate_customer_loyalty_tier dicabut
--                 hak eksekusinya dari role 'authenticated'.
--              Semua pengujian berjalan dalam transaksi terisolasi dengan ROLLBACK.
-- ==============================================================================

BEGIN;

-- 1. Siapkan data pelanggan uji sebagai role postgres/admin
DO $$
DECLARE
    v_test_cust_id UUID := 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
BEGIN
    INSERT INTO public.customers (id, name, phone, email, loyalty_tier)
    VALUES (v_test_cust_id, 'Pelanggan Uji Hak Akses', '081288880001', 'security@test.com', 'BRONZE')
    ON CONFLICT (id) DO NOTHING;
END;
$$;

-- 2. Alihkan konteks eksekusi ke role 'authenticated' (Simulasi Kasir Login)
SET LOCAL ROLE authenticated;
-- Simulasikan JWT auth.uid() untuk memenuhi RLS policies
SELECT set_config('request.jwt.claim.sub', '11111111-2222-3333-4444-555555555555', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

DO $$
DECLARE
    v_test_cust_id UUID := 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    v_new_cust_id UUID := 'bbbbbbbb-cccc-dddd-eeee-ffffffffffff';
    v_error_caught BOOLEAN := false;
    v_tier_result TEXT;
BEGIN
    RAISE NOTICE '============================================================';
    RAISE NOTICE 'MEMULAI PENGUJIAN 2: HAK AKSES ROLE AUTHENTICATED (KASIR)';
    RAISE NOTICE '============================================================';

    -- --------------------------------------------------------------------------
    -- UJI 1: PERCOBAAN UPDATE MANUAL KOLOM loyalty_tier OLEH KASIR
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- UJI 1: PERCOBAAN UPDATE loyalty_tier SECARA LANGSUNG ---';
    v_error_caught := false;
    BEGIN
        -- Kasir mencoba mempromosikan pelanggan ke 'GOLD' secara ilegal
        UPDATE public.customers
        SET loyalty_tier = 'GOLD'
        WHERE id = v_test_cust_id;
    EXCEPTION
        WHEN insufficient_privilege THEN -- SQLSTATE 42501
            v_error_caught := true;
            RAISE NOTICE '-> Berhasil ditolak: PostgreSQL melempar 42501 (insufficient_privilege).';
    END;

    ASSERT v_error_caught = true,
        'KEGAGALAN KEAMANAN: Role authenticated tidak boleh memiliki hak UPDATE pada kolom loyalty_tier!';
    RAISE NOTICE '[PASS] Uji 1: Percobaan UPDATE manual loyalty_tier oleh kasir berhasil diblokir.';

    -- --------------------------------------------------------------------------
    -- UJI 2: PERCOBAAN INSERT DENGAN MENYERTAKAN loyalty_tier
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- UJI 2: PERCOBAAN INSERT DENGAN KOLOM loyalty_tier ---';
    v_error_caught := false;
    BEGIN
        -- Kasir mencoba membuat pelanggan baru langsung dengan status 'GOLD'
        INSERT INTO public.customers (id, name, loyalty_tier)
        VALUES (v_new_cust_id, 'Pelanggan Tamper', 'GOLD');
    EXCEPTION
        WHEN insufficient_privilege THEN -- SQLSTATE 42501
            v_error_caught := true;
            RAISE NOTICE '-> Berhasil ditolak: PostgreSQL melempar 42501 (insufficient_privilege).';
    END;

    ASSERT v_error_caught = true,
        'KEGAGALAN KEAMANAN: Role authenticated tidak boleh memiliki hak INSERT pada kolom loyalty_tier!';
    RAISE NOTICE '[PASS] Uji 2: Percobaan INSERT dengan nilai loyalty_tier berhasil diblokir.';

    -- --------------------------------------------------------------------------
    -- UJI 3: INSERT RESMI (HANYA KOLOM PROFIL YANG DIIZINKAN)
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- UJI 3: INSERT DATA PELANGGAN NORMAL OLEH KASIR ---';
    -- Frontend createCustomer hanya mengirim name, phone, email (tanpa loyalty_tier)
    INSERT INTO public.customers (id, name, phone, email)
    VALUES (v_new_cust_id, 'Pelanggan Resmi Baru', '081277770001', 'resmi@puridonuts.com');

    -- Nilai loyalty_tier otomatis terisi 'BRONZE' dari nilai default database
    SELECT loyalty_tier INTO v_tier_result FROM public.customers WHERE id = v_new_cust_id;
    ASSERT v_tier_result = 'BRONZE',
        'Gagal Uji 3: Pelanggan baru harus otomatis bernilai BRONZE, didapat ' || COALESCE(v_tier_result, 'NULL');
    RAISE NOTICE '[PASS] Uji 3: Kasir berhasil menambahkan pelanggan normal, loyalty_tier otomatis BRONZE.';

    -- --------------------------------------------------------------------------
    -- UJI 4: UPDATE RESMI (HANYA KOLOM PROFIL YANG DIIZINKAN)
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- UJI 4: UPDATE DATA PROFIL NORMAL OLEH KASIR ---';
    UPDATE public.customers
    SET name = 'Nama Pelanggan Diperbarui Kasir',
        phone = '081277779999'
    WHERE id = v_test_cust_id;

    SELECT name INTO v_tier_result FROM public.customers WHERE id = v_test_cust_id;
    ASSERT v_tier_result = 'Nama Pelanggan Diperbarui Kasir', 'Gagal Uji 4: Update nama profil harus berhasil.';
    RAISE NOTICE '[PASS] Uji 4: Kasir berhasil memperbarui nama dan telepon pelanggan.';

    -- --------------------------------------------------------------------------
    -- UJI 5: EKSEKUSI FUNGSI INTERNAL calculate_customer_loyalty_tier
    -- --------------------------------------------------------------------------
    RAISE NOTICE '--- UJI 5: PEMANGGILAN LANGSUNG FUNGSI INTERNAL ---';
    v_error_caught := false;
    BEGIN
        PERFORM public.calculate_customer_loyalty_tier(v_test_cust_id);
    EXCEPTION
        WHEN insufficient_privilege THEN
            v_error_caught := true;
            RAISE NOTICE '-> Berhasil ditolak: PostgreSQL melempar 42501 (insufficient_privilege).';
    END;

    ASSERT v_error_caught = true,
        'KEGAGALAN KEAMANAN: Role authenticated tidak boleh memiliki hak EXECUTE pada calculate_customer_loyalty_tier!';
    RAISE NOTICE '[PASS] Uji 5: Fungsi internal aman dari pemanggilan langsung oleh kasir.';

    RAISE NOTICE '============================================================';
    RAISE NOTICE 'SEMUA PENGUJIAN HAK AKSES AUTHENTICATED BERHASIL 100%%!';
    RAISE NOTICE '============================================================';
END;
$$;

-- Kembalikan role ke default sebelum rollback
RESET ROLE;

-- BATALKAN TRANSAKSI
ROLLBACK;
